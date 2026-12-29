# Setting up and publishing

## On your own computer

You need [Node](https://nodejs.org) 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

The server runs at `http://localhost:4000`, with a database of its own in `server/data/`. Then the app, in a second window:

```bash
cd mobile
```

```bash
npm install
```

```bash
EXPO_PUBLIC_SERVER_URL=http://localhost:4000 npx expo start --web
```

**PostgreSQL** isn't needed for this. To use one anyway, with Docker:

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up -d
```

or put its address into `server/.env` as `DATABASE_URL`. **Changing tables** ("migrations") isn't a step of its own: the server does it when it starts ([DATABASE_DESIGN.md](DATABASE_DESIGN.md#changing-a-table)).

**Redis and LiveKit** aren't used, so there is nothing to set up ([TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md)).

## The server, online

The steps are in [README.md](../README.md#releasing). In short:

1. `npm test`.
2. A snapshot at Neon.
3. Code to GitHub.
4. Render → *retro-game* → **Manual Deploy → Deploy latest commit**.
5. `/api/health/ready` must say `ok` and `argon2id`.
6. Raise `APP_NEWEST` when a new app is out.

**Back again:** Render → *Events* → the last good version → *Rollback*. The older server understands the newer tables, because columns are only ever added. From a version with short tokens (2.5.0) back to one before it, everybody has to sign in again; accounts and scores stay.

**Another host** needs Node 22, WebSockets, and the two settings `DATABASE_URL` and `JWT_SECRET` from the old one. `Dockerfile` builds one container with everything.

## The app

| | |
|---|---|
| **Android, for friends** | `npm run apk` in `mobile/`. The steps and how to install it: [ANDROID_RELEASE.md](../mobile/ANDROID_RELEASE.md) |
| **Google Play** | `npm run aab`: [STORES.md](../mobile/STORES.md) |
| **iPhone** | Xcode or Expo's build service, and an Apple Developer account: [STORES.md](../mobile/STORES.md) |
| **A version for developing**, that shows changes at once | `npx expo run:android` with a phone or emulator connected |

The number `versionCode` in `mobile/app.json` has to go up with every version, and every version has to be signed with the key in `mobile/credentials/`.

## Later: many players

Not now. If one day thousands play at the same time, the same program fits on AWS: a load balancer in front, several containers (ECS Fargate), Redis (ElastiCache), PostgreSQL (RDS), pictures in S3, logs in CloudWatch. That costs many times as much from the first day, and needs the second-server work from [REALTIME_COMMUNICATION.md](REALTIME_COMMUNICATION.md#a-second-server). What the present way costs: [launch-plan.md](launch-plan.md#7-what-it-costs).
