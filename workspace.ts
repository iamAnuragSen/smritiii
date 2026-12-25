import express, { type Request, type Response } from 'express';
import { MongoClient, MongoServerError, ObjectId } from 'mongodb';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { OAuth2Client } from 'google-auth-library';

const derive = promisify(scrypt);
const random = () => randomBytes(32).toString('hex');
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const names = [
  'entries',
  'activities',
  'followUps',
  'blockers',
  'dailyPlans',
  'dailyReviews',
  'preferences',
];
const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smritiii', {
  serverSelectionTimeoutMS: 5000,
});
const db = client.db(process.env.MONGODB_DB || undefined);
const users = db.collection('users');
const sessions = db.collection('sessions');
const duration = 30 * 86400000;
const cookies = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
};
const configuredAppUrl = process.env.APP_URL?.trim();
const isLocalAppUrl =
  !configuredAppUrl || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(configuredAppUrl);
const appOrigin =
  process.env.VERCEL && isLocalAppUrl
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'http://localhost:3000'
    : configuredAppUrl || 'http://localhost:3000';
const google = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  new URL('/api/db/callback', appOrigin).href,
);

async function initialize() {
  await client.connect();
  await users.createIndex({ email: 1 }, { unique: true });
  await users.createIndex({ googleId: 1 }, { unique: true, sparse: true });
  await sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await sessions.createIndex({ token: 1 }, { unique: true });
  for (const name of names) {
    await db.collection(name).createIndex({ ownerId: 1, docId: 1 }, { unique: true });
    await db.collection(name).createIndex({ ownerId: 1, updated: -1 });
  }
}

let ready: Promise<void> | undefined;
function route(handler: (req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.get('X-Workspace') !== '1') return res.sendStatus(403);
    try {
      ready ??= initialize().catch((e) => {
        ready = undefined;
        throw e;
      });
      await ready;
      await handler(req, res);
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        return res.status(409).json({ error: 'This account or record already exists.' });
      console.error('Workspace request failed', error instanceof Error && error.name);
      res
        .status(503)
        .json({ error: 'Workspace unavailable. Check MongoDB and server configuration.' });
    }
  };
}

const token = (req: Request) =>
  digest(req.headers.cookie?.match(/(?:^|; *)workspace=([a-f0-9]{64})/)?.[1] || '');
async function session(req: Request) {
  return sessions.findOne({ token: token(req), expires: { $gt: new Date() } });
}
async function login(req: Request, res: Response, id: ObjectId) {
  const record = await users.findOne({ _id: id });
  if (!record) throw new Error('Missing account');
  const user = { uid: id.toHexString(), email: record.email, displayName: record.displayName };
  const secret = random();
  await sessions.deleteOne({ token: token(req) });
  await sessions.insertOne({
    user,
    token: digest(secret),
    expires: new Date(Date.now() + duration),
  });
  res.cookie('workspace', secret, { ...cookies, maxAge: duration });
  return user;
}

export const closeWorkspace = () => client.close();
export const workspace = express.Router();
const googleEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
);
workspace.get('/providers', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ google: googleEnabled });
});
workspace.get(
  '/session',
  (req, res, next) => {
    if (!req.headers.cookie?.includes('workspace='))
      return res.set('Cache-Control', 'no-store').json(null);
    next();
  },
  route(async (req, res) => res.json((await session(req))?.user ?? null)),
);
workspace.post(
  '/logout',
  route(async (req, res) => {
    await sessions.deleteOne({ token: token(req) });
    res.clearCookie('workspace', cookies).json(null);
  }),
);
workspace.post(
  ['/register', '/login'],
  route(async (req, res) => {
    const { email: raw, password, displayName } = req.body;
    const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 1024
    )
      return res
        .status(400)
        .json({ error: 'Enter a valid email and a password of 8–1024 characters.' });
    if (req.path === '/register') {
      const salt = random();
      const hash = ((await derive(password, salt, 64)) as Buffer).toString('hex');
      const name = typeof displayName === 'string' ? displayName.trim() : '';
      const result = await users.insertOne({
        email,
        salt,
        hash,
        displayName: (name || email.split('@')[0]).slice(0, 80),
      });
      return res.json(await login(req, res, result.insertedId));
    }
    const account = await users.findOne({ email });
    const key = (await derive(password, account?.salt || random(), 64)) as Buffer;
    if (!account?.hash || !timingSafeEqual(key, Buffer.from(account.hash, 'hex')))
      return res.status(401).json({ error: 'Invalid email or password.' });
    res.json(await login(req, res, account._id));
  }),
);
workspace.get('/google', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!googleEnabled)
    return res
      .status(400)
      .send('Google login is not configured. Close this window and use email.');
  const state = random();
  res.cookie('oauth', state, { ...cookies, maxAge: 600000 });
  res.redirect(google.generateAuthUrl({ scope: ['openid', 'email', 'profile'], state }));
});
workspace.get(
  '/callback',
  route(async (req, res) => {
    const state = req.headers.cookie?.match(/(?:^|; *)oauth=([a-f0-9]{64})/)?.[1];
    res.clearCookie('oauth', cookies);
    if (!state || req.query.state !== state || typeof req.query.code !== 'string')
      return res.sendStatus(403);
    const { tokens } = await google.getToken(req.query.code);
    const profile = (
      await google.verifyIdToken({
        idToken: tokens.id_token!,
        audience: process.env.GOOGLE_CLIENT_ID,
      })
    ).getPayload();
    if (!profile?.email_verified || !profile.email) return res.sendStatus(403);
    const email = profile.email.toLowerCase();
    let account = await users.findOne({ $or: [{ googleId: profile.sub }, { email }] });
    if (account) {
      if (!account.googleId) {
        await users.updateOne({ _id: account._id }, { $set: { googleId: profile.sub } });
      }
    } else {
      const inserted = await users.insertOne({
        googleId: profile.sub,
        email,
        displayName: (profile.name || email.split('@')[0]).slice(0, 80),
      });
      account = await users.findOne({ _id: inserted.insertedId });
    }
    await login(req, res, account!._id);
    res.send('<script>window.close()</script>Signed in. Close this window.');
  }),
);

workspace.all(
  '/data/:name',
  route(async (req, res) => {
    const ownerId = (await session(req))?.user.uid;
    if (!ownerId) return res.sendStatus(401);
    if (ownerId !== req.get('X-Owner')) return res.sendStatus(403);
    const name = String(req.params.name);
    if (!names.includes(name)) return res.sendStatus(404);
    const collection = db.collection(name);
    const docId = req.query.id;
    if (req.method === 'GET' && docId === undefined) {
      const limit = Math.min(1000, Math.max(1, parseInt(String(req.query.limit)) || 250));
      return res.json(
        await collection
          .find({ ownerId }, { projection: { _id: 0 } })
          .sort({ updated: -1 })
          .limit(limit)
          .toArray(),
      );
    }
    if (typeof docId !== 'string' || !docId || docId.length > 256) return res.sendStatus(400);
    const filter = { ownerId, docId };
    if (req.method === 'GET')
      return res.json(await collection.findOne(filter, { projection: { _id: 0 } }));
    if (req.method === 'DELETE') {
      await collection.deleteOne(filter);
      return res.json(null);
    }
    if (!['POST', 'PATCH', 'PUT'].includes(req.method)) return res.sendStatus(405);
    if (!req.is('application/json') || !req.body || Array.isArray(req.body))
      return res.sendStatus(400);
    const fields = Object.fromEntries(
      Object.entries(req.body).filter(
        ([key]) =>
          /^[a-zA-Z][a-zA-Z0-9]*$/.test(key) &&
          !['constructor', 'ownerId', 'docId', 'created', 'updated'].includes(key),
      ),
    );
    const updated = Date.now();
    if (req.method === 'POST') {
      await collection.insertOne({ ...fields, ...filter, created: updated, updated });
    } else {
      const result = await collection.updateOne(
        filter,
        { $set: { ...fields, updated }, $setOnInsert: { created: updated } },
        { upsert: req.method === 'PUT' },
      );
      if (!result.matchedCount && !result.upsertedCount) return res.sendStatus(404);
    }
    res.json(null);
  }),
);
