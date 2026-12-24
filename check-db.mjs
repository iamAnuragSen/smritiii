import assert from 'node:assert/strict';
import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
let server, close;
const mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } });
try {
  process.env.MONGODB_URI = mongo.getUri('test');
  delete process.env.MONGODB_DB;
  const { workspace, closeWorkspace } = await import('./workspace.ts');
  close = closeWorkspace;
  const app = express();
  app.use(express.json(), workspace);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  let cookie = '',
    owner = '';
  async function call(path, method = 'GET', body, status = 200) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method,
      headers: { cookie, 'X-Workspace': '1', 'X-Owner': owner, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, status, path + ' ' + res.status);
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return res.json().catch(() => null);
  }
  const credentials = { email: 'test@example.org', password: 'testing123' };
  owner = (await call('/register', 'POST', credentials)).uid;
  assert.equal((await call('/session')).uid, owner);
  const entry = '/data/entries?id=abc';
  await call(entry, 'POST', { ownerId: 'fake', progress: 0 });
  await call(entry, 'PATCH', { progress: 50 });
  assert.equal((await call(entry)).progress, 50);
  assert.equal((await call(entry)).ownerId, owner);
  await call('/data/preferences?id=default', 'PUT', { payload: { test: true } });
  await call('/logout', 'POST');
  await call(entry, 'GET', undefined, 401);
  await call('/register', 'POST', { ...credentials, email: 'second@example.org' });
  await call(entry, 'GET', undefined, 403);
  assert.equal((await call('/login', 'POST', credentials)).uid, owner);
  await call(entry, 'DELETE');
  assert.deepEqual(await call('/data/entries'), []);
  console.log('MongoDB integration passed');
} finally {
  server?.close();
  await close?.();
  await mongo.stop();
}
