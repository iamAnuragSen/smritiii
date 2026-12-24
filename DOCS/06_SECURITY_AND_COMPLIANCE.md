# 06 — Workspace security and operational limits

## Authentication

[workspace.ts](../workspace.ts) normalizes email addresses and accepts passwords of 8–1,024 characters. It uses a random salt, scrypt and timing-safe comparison. Email registration signs the user in immediately without email verification. Google OAuth checks a state cookie and verifies the ID token and verified email. An existing password account with the same address is not automatically linked.

## Sessions and access

The HTTP-only `workspace` cookie contains a random token. MongoDB stores its SHA-256 digest, a user summary and a 30-day expiry. Session lookup checks expiry even before TTL cleanup. Logout revokes that session. Cookies use SameSite=Lax and enable Secure in production.

The router checks `X-Workspace: 1` for writes and verifies `X-Owner` against the session for data requests. It derives the database owner from the session. Only the seven [workspace collections](05_API_AND_DATA_MODEL.md) are accessible through the generic data route. Outer ownership and timestamp fields are server-controlled.

## Limits to account for

- The generic route allows owners to update and delete activities. History is editable. Client validation alone cannot guarantee record shape or task invariants.
- Guest records remain in the browser after sign-in or import. Anyone sharing that browser profile may see them.
- AI endpoints have separate access behavior. Guest users can send content to them. AI requests set `store: false` in the SDK. This setting alone does not establish a retention or compliance guarantee.
- The current implementation has no built-in login rate limit or password reset workflow.

## Deployment checklist

Keep MongoDB and OAuth secrets in server environment variables. Use HTTPS with `NODE_ENV=production`. Restrict database access to the application environment. Review request limits, account recovery, backups and deletion procedures before deployment. Run `npm run test:db` to exercise login, session revocation and owner checks. See the [developer guide](08_DEVELOPER_GUIDE.md) for setup.
