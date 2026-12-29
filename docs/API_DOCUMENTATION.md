# Addresses and messages of the server

**The full list is in [api/README.md](api/README.md):** every web address and every live message, with a sentence for each. `npm run api-docs` writes it from the server itself, and a test fails when something is missing. For Postman: *Import* → [api/retro-game.postman_collection.json](api/retro-game.postman_collection.json).

## How a request looks

```
POST /api/auth/login            { "username": "asha", "password": "…", "session": 1, "device": "Pixel 9", "app": "2.5.0" }
→ { "token": "…", "refreshToken": "…", "expiresIn": 900, "user": { … } }

GET /api/me                     Authorization: Bearer <token>
```

- Everything is JSON, except photos.
- With `session: 1` the phone gets a short token and one for renewing it ([AUTHENTICATION_AND_SECURITY.md](AUTHENTICATION_AND_SECURITY.md)). Without it, as in apps up to 2.4.0, one token for 30 days.

## Mistakes

```
{ "error": "You can only write to your friends.", "code": "forbidden", "requestId": "k3f9…" }
```

| Status | `code` | Meaning |
|---|---|---|
| 400 | `invalid`, `not_allowed`, `weak_password` | Something is missing, or the rules don't allow it |
| 401 | `unauthenticated`, `session_over` | Sign in again |
| 403 | `forbidden` | Not for you |
| 404, 410 | `not_found`, `gone` | Not there, or not any more |
| 409 | `conflict` | Somebody was faster, such as with a name |
| 413 | `too_large` | A photo that is too big |
| 429 | `too_many_requests` | Too often. Wait a moment |
| 500 | `server_error` | Our fault. Details are only in the log, under `requestId` |
| 503 | `unavailable` | Starting, or closed for repairs |

`error` is a sentence for the player; the app has it in English, Tamil and Hindi. `code` is for the app. A stack trace, a password or a token never leaves the server.

Live messages answer `{ ok: true, … }` or `{ ok: false, error, code }`: see [REALTIME_COMMUNICATION.md](REALTIME_COMMUNICATION.md).

## Is it running?

| Address | For |
|---|---|
| `GET /api/health` | Render's check. Never touches the database, so it can be asked all the time |
| `GET /api/health/ready` | After an update: is the database there, which version runs, are passwords hashed with Argon2 |
