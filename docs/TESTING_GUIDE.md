# Testing

```bash
npm test
```

Nothing has to be set up: the tests bring their own database and stand-ins for Google and Firebase. It takes about two minutes. One file alone:

```bash
node --test server/test/chat.test.js
```

## What is there

| Kind | Files (`server/test/`) |
|---|---|
| **Rules of every game**, alone | `engine`, `wwe-engine`, `bingo-engine`, `ace-engine` |
| **A referee** that shares no code with the game checks every move of whole matches | `raja-rounds`, `card-rounds`, `bingo-rounds`, `ace-rounds`, each also `-phone` |
| **Real rooms over real connections:** out of turn, twice, somebody else's card, lost line, full table | `multiplayer`, `wwe`, `cricket`, `bingo`, `ace`, `rounds`, `absence` |
| **Accounts and tokens** | `accounts`, `sign-in`, `sessions`, `phone-session`, `delete-account` |
| **Friends, messages, rankings** | `social`, `chat`, `ranking` |
| **When something breaks** | `crash` (the server is killed in the middle of five matches), `restore`, `server`, `versions` |
| **Nonsense and misuse** | `nonsense` |
| **Order in the project** | `structure`, `contract`, `engine-copy`, `language` |
| **The app's own code** | `phone-db`, `phone-session`, `*-phone`, `computer`, `*-table`, `voice*` |

Against a real PostgreSQL instead of the small one: set `TEST_DATABASE_URL` for `multiplayer`, `sessions`, `chat` and `ranking`.

## The scenarios you asked for

| Scenario | Where |
|---|---|
| Losing the line and coming back in a match | `absence`, `multiplayer` |
| The same move twice, a move out of turn | `ace`, `wwe`, `bingo`, `rounds`, `nonsense` |
| Wrong room code, somebody else's room | `server`, `multiplayer`, `chat` |
| A blocked player writes | `chat` |
| A match ends twice, a rating counts twice | `ranking` |
| The server starts again | `crash`, `restore` |
| Two people looking for a match at once | not yet: there is no matchmaking |

## In the app

```bash
cd mobile
```

```bash
npm run check
```

finds the two mistakes that stop an app on somebody's phone: a name that doesn't exist, and a hook that isn't always called. The screens are looked at with `.claude/skills/retro-game/scripts/`: `many-phones.mjs` opens as many phones as a match needs in a browser and finds text that is cut off or covered; `emulator.mjs` taps through the installed app.

## By itself

`.github/workflows/tests.yml` runs all of it with every upload to GitHub, with Node 22 and 24, and tries whether the app can be put together.

## Not there

- **Maestro** (whole ways through the app on a real phone) and **k6** (load): see [DEVELOPMENT_ROADMAP.md](../DEVELOPMENT_ROADMAP.md). How much the server takes was measured with a tool of our own: [server-report.md](server-report.md).
- **Real phones.** No test replaces two people with two phones: voices on mobile data, Google's window, a link from WhatsApp, notifications.
- That all tests pass doesn't mean the app is ready for the public. What is still needed for that: [launch-plan.md](launch-plan.md).
