# Architecture

Retro Game is **one server program made of separate parts** (a modular monolith) and **one app** for Android and iPhone.

```
 phones ──HTTPS──▶  Express        sign-in, profiles, friends, messages, rankings, card managers
        ──WSS────▶  Socket.IO      rooms, matches, who is online, messages, table talk
        ──WSS────▶  /voice         voices of two phones that can't reach each other directly (still encrypted)
        ◀─WebRTC──▶ phones         voices, straight from phone to phone
                      │
                 PostgreSQL        accounts, rooms with their matches, results, friends, messages
```

## The parts of the server (`server/src/`)

| Part | What it does | May use |
|---|---|---|
| `platform/` | What every game shares: rooms, codes, clocks, saving, who is missing, the contract for games, ratings, log, errors, limits, web pages | nothing else |
| `game/`, `rooms.js` | Raja Rani | `platform` |
| `games/wwe`, `bingo`, `ace` | One folder for each game. They don't know each other | `platform` |
| `games/cricket` | Cricket Cards at the table of WWE Cards | `platform`, `games/wwe` |
| `auth.js`, `sessions.js`, `google.js`, `apple.js`, `firebase.js` | Accounts, signed-in phones, Google, Apple, password emails | `platform` |
| `social/` | Friends, who is online, invitations, blocks, reports, notifications | `platform` |
| `chat/` | Private messages and table talk | `platform` |
| `ranking/` | Ranking lists, results, XP, achievements | `platform` |
| `voice.js`, `voiceRelay.js`, `ice.js` | Introducing two phones to each other, and passing voices on | `game` (one kind of error) |
| `app.js`, `index.js` | Put everything together | all |

`server/test/structure.test.js` fails as soon as a part uses one it shouldn't. Where one part needs something from another, `app.js` hands it over: `chat` gets a function "are these two friends?" and never sees the friends' tables. So any part could become a service of its own later.

## The app (`mobile/src/`)

| Folder | What is in it |
|---|---|
| `app/` | The screens (Expo Router). They show and ask; no rules in here |
| `platform/` | What belongs to no game: sign-in, languages, friends, messages, ranking, settings, computers, voices |
| `games/<id>/` | One game: its look, its screens, its computers (`computer/`) and its rules for one phone (`local/`) |
| `state/` | What the app knows right now: account, connection, friends, messages, voices |
| `kit/` | Buttons, pop-ups and inputs. They take on the look of the game around them |
| `db/` | The database on the phone (SQLite) |

**The rules exist once.** They are written in `server/src/games/<id>/`. `npm run copy-rules` copies them into the app for games on one phone and against computers, and a test fails if the two differ.

## The most important decisions

1. **The server decides everything online.** Phones send wishes ("I play this card"). The server checks, carries out, and sends each player only what they may see.
2. **One change at a time.** Every action in the rooms of a game goes through one queue. Two taps, or a tap and the clock, can't get in each other's way.
3. **Every move is saved at once.** If the server dies, matches go on where they were.
4. **One server is enough for now.** Rooms and presence live in its memory. What changes with a second server: [REALTIME_COMMUNICATION.md](REALTIME_COMMUNICATION.md#a-second-server).

Why Express and not NestJS, SQL and not Prisma, and so on: [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md).
