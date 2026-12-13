# ADR-0003: Server-side sessions in PostgreSQL with HttpOnly cookies

- Status: Accepted
- Date: 2026-12-02

## Context

We need login, logout, "log out everywhere", immediate effect when a member is removed, and password reset that ends other sessions. Frontend and API are served from the same origin (CloudFront path routing in AWS, Vite proxy locally). There is a single backend.

## Decision

Implement a small session module ourselves:

- On login/register, generate 32 bytes with `crypto.randomBytes`, send them base64url-encoded in a cookie, and store only `sha256(token)` in `sessions.token_hash`.
- Cookie: `HttpOnly`, `Secure` (outside local), `SameSite=Lax`, `Path=/`, no `Domain` attribute (host-only).
- Each request: hash the cookie, look up a non-expired session, load the user. Update `last_seen_at` at most once per few minutes to limit writes.
- Expiry: 7 days idle, 30 days absolute. New session ID on login and password change (prevents session fixation).
- Logout deletes the row; password reset deletes all of the user's sessions.
- CSRF defense: `SameSite=Lax` plus `Origin` check plus a required custom header on unsafe methods.
- Passwords hashed with Argon2id.

## Alternatives considered

| Option | Trade-off |
|--------|-----------|
| JWT access + refresh tokens | Stateless verification is useful across many services; here it adds refresh-token rotation, revocation lists, and storage decisions (localStorage is XSS-exposed) for no benefit |
| express-session + connect-pg-simple | Less code, but stores the raw session ID and hides the mechanism we want to learn |
| Managed auth (Cognito, Auth0, Clerk) | Excellent for production speed and features like SSO/MFA; less learning and vendor lock-in. Reconsider for SSO/MFA post-MVP |

## Consequences

- One indexed database lookup per authenticated request (cheap; cacheable later if measured).
- We own security-sensitive code, so it gets focused tests and review.
- Revocation is immediate and simple.
