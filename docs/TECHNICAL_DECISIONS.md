# Which technology Retro Game uses, and why

29 December 2026. The master prompt asks for a certain stack, "unless you identify a genuine technical limitation", and wants every replacement written down before it is made. This is that document. It compares the list with what the project really uses. **Nothing was replaced.** One thing was added since: Argon2id for passwords.

## In short

- **The architecture you ask for is already there:** one program of separate modules (a modular monolith). A test now makes sure it stays that way.
- **Most tools on the list would replace something that works.** NestJS, Prisma, Jest and a complete change to TypeScript would mean writing 9,200 lines of server and 13,000 lines of tests again, for a game that plays exactly as before.
- **LiveKit has a real limit here:** its free plan ends after about 16 hours of play a month for all players together, and it can't run on Render.
- **Taken over today:** tests that run by themselves on GitHub, and a Postman collection of the whole server.
- **Recommended for new parts:** TypeScript, file by file. That needs your yes.

## 1. The list, one by one

| Asked for | Today | Decision | Why |
|---|---|---|---|
| **React Native, Expo, Expo Router** | The same | Keep | – |
| **TypeScript** | JavaScript with explained types in comments | **New parts, if you agree** | Section 4 |
| **TanStack Query** | Own small layer with a copy on the phone (`lib/cachedApi.js`, SQLite) | Keep | Most of the screens live on messages from the server, not on questions to it. Worth it when there are many lists |
| **Zustand** | React's own contexts (`state/`) | Keep | Six small files do it |
| **Socket.IO** | The same, on both sides | Keep | – |
| **LiveKit** | WebRTC from phone to phone, with a way over our server | **Don't switch** | Section 3 |
| **Node.js, REST** | The same | Keep | – |
| **NestJS** | Express 5 with modules of our own | Keep | It orders code. The code is in order (section 2), and players would notice nothing |
| **Modular monolith** | Yes | Keep | `server/test/structure.test.js` watches over it |
| **PostgreSQL, Neon** | The same | Keep | – |
| **Prisma** | SQL written by hand. Tables grow by steps that can run twice without harm | Keep | Prisma would first have to learn all tables with real accounts in them. The tests run on a small PostgreSQL in memory, without any set-up |
| **Redis** | Nothing | With the second server | Everything the list wants from it (who is online, running rooms) is in the memory of the one server, which is faster. With two servers it becomes necessary |
| **Git, GitHub** | The same | Keep | – |
| **Docker, Docker Compose** | Both files are there | Keep | Never run on this Mac: Docker is installed but not started |
| **Jest** | Node's own test tool, 915 tests | Keep | It does the same and needs no package |
| **Postman** | **New today:** `docs/api/` | Taken over | 108 addresses, read from the server itself |
| **Sentry** | Own crash reports, without names, in our database | For the public launch | Needs an account, and the privacy text has to name it |
| **GitHub Actions** | **New today:** `.github/workflows/tests.yml` | Taken over | Runs with every upload, free for a public project |
| **Expo EAS** | Prepared (`mobile/eas.json`). Android is built on this Mac | For the iPhone app | Needs an Expo and an Apple account |

## 2. The modules

Eighteen were suggested. This is where each one is:

| Module | Where | State |
|---|---|---|
| Auth | `server/src/auth.js`, `sessions.js`, `google.js`, `firebase.js` | There |
| Users | `auth.js`, `db.js` | There |
| Profiles | `social/index.js`, `avatars.js` | There |
| Friends | `social/index.js`, `tables.js` | There |
| Presence | `social/presence.js` | There |
| Matchmaking | – | Not there. The design: [MATCHMAKING_DESIGN.md](MATCHMAKING_DESIGN.md) |
| Rooms | `platform/rooms.js`, `rooms.js` for Raja Rani | There |
| Game session | `platform/rooms.js`, `absence.js`, `handover.js` | There |
| Game engine and registry | `platform/contract.js`, `games/index.js`, `play.js` and `engine.js` of every game | There |
| Bots | On the phone: `mobile/src/platform/computer/`, `mobile/src/games/*/computer/` | There. They play without internet, not in online rooms |
| Rating | `platform/rating.js`, `platform/gameStore.js` | There, one for every game |
| Leaderboard | `ranking/index.js` | There, one for every game |
| Match history | `ranking/index.js` | How each match ended, for 90 days. Not its course, as you wished |
| Chat | `chat/` | There: private messages for 24 hours, and table talk |
| Voice | `voice.js`, `voiceRelay.js`, `ice.js` | There |
| Notifications | `social/push.js` | Built, not set up |
| Achievements | `ranking/awards.js` | There, with XP and levels |
| Report and block | `social/index.js` | There |

**Who uses whom** (measured in the code, and tested from now on):

```
app.js, index.js        put everything together
  games/wwe, bingo, ace     use platform          and don't know each other
  games/cricket             uses platform and the table of games/wwe
  rooms.js (Raja Rani)      uses game and platform
  social                    uses platform         and knows no game
  ranking                   uses platform         and knows no game
  chat                      uses platform         and knows neither games nor friends
  auth                      uses platform, google, firebase
platform                uses nothing of the others
```

So any part could become a service of its own later. Two spots would come first: `social/index.js` holds friends, invitations and links in one file of 495 lines, and `app.js` ties together a lot. Both are easy to divide when something new is added there.

## 3. Voices: why not LiveKit

What the list wants is kept: **voices are WebRTC, and none goes through Socket.IO.** Socket.IO only introduces the phones to each other.

| | Now | LiveKit |
|---|---|---|
| **Free** | From phone to phone: no limit. Over our server: 3 GB a month | [5,000 minutes a month](https://docs.livekit.io/deploy/admin/quotas-and-limits), counted for every person. Five friends use 300 in an hour, so **about 16 hours a month for all players together** |
| **When that is used up** | Phones that reach each other still talk | "New requests fail": silence until next month, or [$50 a month](https://livekit.io/pricing) |
| **On our own server** | Runs on Render | Not possible there: it needs [open UDP ports](https://docs.livekit.io/transport/self-hosting/ports-firewall), and Render [passes on only HTTP](https://render.com/docs/web-services) |
| **In the app** | `react-native-webrtc`, and our own module for the loudspeaker and the volume | Its own version of WebRTC takes the place of ours, so all of that is built and tested again |
| **Where it is better** | – | Many listeners (more than 8), recordings, video |

**One thing to know:** where two phones can't reach each other, their encrypted voices pass through our server, over a connection of its own (`/voice`). Cloudflare's service can take that over, with 1,000 GB a month free. The code for it is there, and it only needs an account of yours and two settings. That is the better next step for voices.

## 4. TypeScript: a way without starting again

TypeScript finds mistakes such as a wrong name before anybody plays. That is a real gain, but not worth rewriting what is tested.

- **New files in TypeScript,** beginning with the next feature. Expo reads them as they are, and Node [runs them without a build since 22.18](https://nodejs.org/api/typescript.html).
- **Old files stay,** and change only when somebody works on them anyway.
- **The rules of the games stay JavaScript** for now, because the same files run on the server and on the phone (`npm run copy-rules`).
- **Needed:** the package `typescript` for checking, one settings file each for the server and the app, and one more step on GitHub.

## 5. Packages added for the server

| Package | Why |
|---|---|
| `@node-rs/argon2` | Argon2id, the way of storing passwords that OWASP recommends first and that you asked for. Node has no Argon2 of its own in version 22, which runs online. It comes ready-made for Mac and Linux, so nothing has to be compiled. Older passwords (bcrypt) go on working |

## 6. When this decision should be looked at again

| When | Then |
|---|---|
| A second server is needed | Redis: who is online, rooms, Socket.IO's messages between servers |
| More than about 8 people should talk together | LiveKit |
| Several developers work on it at once | NestJS and TypeScript everywhere are worth more then |
| The app goes into a store | Sentry or something like it, and EAS for the iPhone |

## 7. What was added on that day

| | |
|---|---|
| `.github/workflows/tests.yml` | All tests with Node 22 and 24, and a try to put the app together. The same steps ran here in a fresh copy with Node 24. The first run on GitHub is still to come, and Node 22 wasn't tried here |
| `docs/api/`, `npm run api-docs` | Every address and live message, as a page to read and for Postman. All requests were sent to a test server: none made it stumble |
| `server/test/structure.test.js` | Fails when a module reaches into one it shouldn't know, or when an address isn't written down |
