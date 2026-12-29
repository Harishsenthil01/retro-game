# Signing in and security

## A signed-in phone

| | Access token | Refresh token |
|---|---|---|
| For | every request and connection | only for getting the next access token |
| Good for | 15 minutes (`ACCESS_MINUTES`) | one use, at most 60 days without use (`REFRESH_DAYS`) |
| On the phone | in memory only | in the phone's secure keystore |
| On the server | not kept (signed, HS256) | only its SHA-256 hash |

**Renewing.** With every use the phone gets a new refresh token and the old one is worthless. If a used one turns up again, somebody has copied it: the session ends for both, and everybody has to sign in again on that phone. One exception: if the answer got lost on the way, the phone may use its old token once more, as long as it has never used the new one.

**Ending.** Signing out, a new password, *Settings → Signed-in phones*, a suspended or deleted account. The live connection of that phone closes at the same moment. At most 10 phones for one account.

**Older apps** (up to 2.4.0) get one token for 30 days, because they don't know how to renew. The next version changes it for a session by itself. `LEGACY_TOKENS=off` ends the old kind, once nobody has such an app any more.

## Passwords

- **Argon2id** (19 MB, 2 rounds, as OWASP recommends). Older bcrypt hashes still work and are replaced at the next sign-in. If the package can't run on a machine, the server says so at the start and uses bcrypt.
- At least 8 characters, not one of the well-known ones, not the username.
- Forgotten: Firebase sends the link ([README](../README.md#google-sign-in-and-emails)). It works once, and the new password signs out all other phones.
- Google: the app never sees the Google password. The server checks Google's signature, whom the answer is for, its age, and a question it had asked itself.
- Apple, on iPhones and iPads: the same checks (`platform/idToken.js`). Somebody can hide their email; then we have an address of Apple's that passes emails on. Whoever deletes the account is asked by Apple once more, so that the app also leaves Apple's list.

## Against misuse

| | Limit |
|---|---|
| Sign-in, registration, Google, Apple | 30 tries each in ten minutes from one address |
| Password emails | 5 in ten minutes to one address, a minute apart; 10 requests from one place |
| Everything together | 1,500 requests a minute from one address |
| Friend requests | 20 at once, then 2 a minute |
| Private messages | 15 at once, then 40 a minute |
| Table talk | 10 at once, then 30 a minute |
| Reports | 5 at once, then one a minute |

## Who may do what

- Every address except sign-in, `meta`, `health` and the web pages needs a token.
- A room: only its players see it, only the host changes rules and starts.
- A move: only by whoever has the turn, and only what the rules allow.
- Messages: only between friends, and not if one has blocked the other or switched messages off.
- Card sets: only the owner sees and changes them. Players for everybody: only `ADMIN_USERS`.
- What a phone claims about winners, points or ratings is never asked for. There is no address for it.

## Secrets

They are environment variables on the server, never in the app and never in the repository ([ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md)). The log leaves out tokens, keys, email addresses and everything that is called like a secret (`platform/log.js`). The key that signs the Android app is in `mobile/credentials/`, which git leaves out: **keep a copy of it somewhere safe**, because without it no phone can update.

## Checked

| Risk | How it is met | Test |
|---|---|---|
| Somebody else's data by changing an id | Every question to the database contains who asks | `accounts`, `social`, `chat`, `sessions` |
| SQL inside a text | Values are never put into the SQL | `nonsense` |
| Nonsense in live messages | Every message of every game with empty, wrong and huge values | `nonsense` |
| Copied token | Rotation, ending of the session | `sessions`, `phone-session` |
| Trying out passwords | Limits, slow hash | `sign-in` |
| Points against a second account of one's own | Two people count for each other at most 10 times a day | `ranking` |
| Packages with known holes | `npm audit`: none on the server | by hand |

**Not done:** a check by somebody from outside, a second factor, and a way for people to download their own data. See [DEVELOPMENT_ROADMAP.md](../DEVELOPMENT_ROADMAP.md).
