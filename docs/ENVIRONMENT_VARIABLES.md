# Settings

The server reads them from its environment. On Render: *retro-game* → **Environment**. On your own computer: copy `server/.env.example` to `server/.env`; `npm run dev` reads it. **None is needed to try things out.**

**Never put a secret into the repository, the app, a chat or a picture.** The column *Secret* says which ones they are.

## Needed online

| Name | What for | Secret |
|---|---|---|
| `DATABASE_URL` | PostgreSQL. Without it the server uses a small one of its own | **yes** |
| `JWT_SECRET` | Signs the access tokens. A new one signs everybody out. Without it one is made and kept in the database | **yes** |

## Switches something on

| Name | What for | Secret |
|---|---|---|
| `FIREBASE_API_KEY` | Emails for a forgotten password. **Still missing on Render** | no, but keep it on the server |
| `GOOGLE_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID` | *Continue with Google* | no |
| `FCM_SERVICE_ACCOUNT` | Notifications while the app is closed. The whole key file as one line | **yes** |
| `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` | Voices over Cloudflare instead of our server | the token: **yes** |
| `TURN_URL` with `TURN_SECRET`, or `TURN_USERNAME` and `TURN_CREDENTIAL` | The same with a server of your own | **yes** |
| `PLAY_STORE_URL`, `APP_STORE_URL`, `APK_URL` | Where people get the app | no |
| `CONTACT_EMAIL` | The address people can write to. It is public | no |
| `ADMIN_USERS` | Who manages players and reads reports, with commas | no |
| `APPLE_TEAM_ID` with `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY` | A deleted account also leaves Apple's list of apps. *Sign in with Apple* itself works without them. The team also lets iPhones open our links | the key: **yes** |
| `APPLE_APP_ID` | The app's ID at Apple, if it is ever not `com.rajarani.game` | no |
| `ANDROID_CERTS` | Which further Android versions of the app may open our links | no |

## Changes how it behaves

| Name | Usual | What for |
|---|---|---|
| `APP_LEAST`, `APP_NEWEST` | – | Older apps are asked to update, or told about the new one |
| `MAINTENANCE` | – | `1` closes the server for repairs |
| `ACCESS_MINUTES` | 15 | How long an access token is good |
| `REFRESH_DAYS` | 60 | After so many days without the app a phone has to sign in again |
| `LEGACY_TOKENS` | on | `off` ends the 30-day tokens of apps up to 2.4.0 |
| `RECONNECT_SECONDS`, `LOBBY_AWAY_SECONDS` | 60, 600 | How long a match, and a lobby, waits for somebody |
| `BLOCKED_WORDS` | – | More words to cover in messages and to refuse in names, with commas |
| `VOICE_GB` | 3 on Render | Gigabytes a month for voices over this server |
| `STUN_URLS` | Google, Cloudflare | How phones find their way to each other |
| `REST_HOURS` | `3-6` | When the server may sleep (time in India) |
| `CORS_ORIGIN` | all | Which websites may use the API |
| `LOG_FORMAT` | JSON online | `text` or `json` |
| `PORT`, `DATA_DIR`, `PGSSL`, `PG_POOL_MAX` | 4000, `server/data/pgdata`, by itself, 10 | Where and how it runs |

Render sets `RENDER`, `RENDER_EXTERNAL_URL` and `RENDER_GIT_COMMIT` itself; elsewhere `PUBLIC_URL` says at which address people reach the server.

## Not used

`REDIS_URL`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `SENTRY_DSN`: there is nothing in the code that would read them. Why, and when that changes: [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md).

## The app

| Name | When | What for |
|---|---|---|
| `EXPO_PUBLIC_SERVER_URL` | while building | Another server than the one in `mobile/app.json`. **Everybody can read what is built into an app**, so nothing secret belongs there |
