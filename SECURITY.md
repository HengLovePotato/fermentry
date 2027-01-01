# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Reporting a vulnerability

Please **don't** report security problems in public issues. Use GitHub's private vulnerability
reporting instead:
[report a vulnerability](https://github.com/HengLovePotato/fermentry/security/advisories/new).

Include what you found, how to reproduce it, and what an attacker could do with it. You can expect an
acknowledgement within a few days and a plan for a fix after that. Please give us a reasonable time to
release a fix before you disclose the issue publicly; we are happy to credit you.

## How Fermentry protects data

- Passwords are hashed with scrypt (N=2^15, r=8, p=1) and a random salt; unknown emails are checked
  against a dummy hash so sign-in takes the same time either way.
- Session tokens are 256 random bits; only their SHA-256 hash is stored. Cookies are `HttpOnly`,
  `SameSite=Lax`, and `Secure` when the app runs on HTTPS.
- Changing the password signs out every other session.
- Every query is scoped to the signed-in user; other users' records answer 404. The database also
  keeps batches in their owner's vessels with a composite foreign key.
- Sign-in and sign-up are rate limited (10 attempts per IP per 15 minutes, in memory).
- Responses carry a Content Security Policy, `X-Content-Type-Options: nosniff`, a strict referrer
  policy and a permissions policy. API responses are `Cache-Control: no-store`.
- Form posts are checked against the app's origin; the JSON API only accepts `application/json`.

## Running it safely

- Serve it over HTTPS and set `ORIGIN` to the public `https://` URL.
- Use a strong, private database password (the values in `.env.example` and `docker-compose.yml`
  are for local development only).
- Set `SEED_DEMO=false` in production so the demo accounts with their public password are not
  created.
- The rate limiter is per process; behind several instances, add rate limiting at the proxy.
