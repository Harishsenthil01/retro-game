# What comes next

29 December 2026. What exists, with proof, is in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). This page is about what is still to be built, and where to go on. Tick things off here and move them there **only after they were run**.

## Where each phase stands

| Phase | State |
|---|---|
| **1. Foundation** | Done: settings, log, errors with codes, health checks, documentation, tests on GitHub (first run still to come) |
| **2. Accounts** | Done: short and renewable tokens, Argon2id, list of signed-in phones, account status |
| **3. Friends and messages** | Done: friends, presence, private messages, table talk. Notifications to closed apps wait for two files from Firebase |
| **4. Playing together** | Mostly done: contract, private rooms, invitations, coming back, every move once. **Missing: matchmaking, filling up a room** |
| **5. Competition** | Mostly done: ratings, lists, results, achievements, XP. **Missing: 15 levels, computers at online tables** |
| **6. Voices, spectators** | Voices done, without LiveKit. **Missing: spectators** |
| **7. Safety and load** | Started: tests of misuse, limits, crash. **Missing: k6, Maestro, a warning when the server is down** |
| **8. Going public** | Started: guides, launch plan. **Missing: most of [the launch plan](docs/launch-plan.md)** |

## Next session: Phase 4

Start with `server/src/matchmaking/`. The design is in [docs/MATCHMAKING_DESIGN.md](docs/MATCHMAKING_DESIGN.md).

- [ ] Settings `MATCH_WAIT_FRIENDS`, `MATCH_WAIT_PLAYERS`, and one in the room: may computers fill up?
- [ ] `match:find`, `match:stop`: one entry for each account and game, closest rating first
- [ ] Filling up a room of friends: friends, then people who are looking, then computers
- [ ] The page *Find players* in every game, and the state of it in the lobby
- [ ] Tests: two at once, looking twice, losing the line while a match is found, a friend in the last second
- [ ] A number of its own for every move (`moveId`), so that a phone may send one again without asking whether it arrived. Today the number of the turn does that job

## After that: Phase 5

- [ ] Computers on the server, for online tables (`platform/bots.js`), with moves through the contract
- [ ] 15 levels behind the three that people see, **measured** by letting them play each other ([plan](docs/GAME_ENGINE_ARCHITECTURE.md#planned-15-levels))
- [ ] Choosing the level by the rating of the people at the table

## Phase 6

- [ ] Spectators: `view(state, null)` for somebody without a seat, 30 seconds late, only where the host allows it
- [ ] Look at LiveKit again if more than eight people should hear each other

## Phase 7

- [ ] k6: signing in, 200 connections, 40 matches at once, with a note on what it doesn't show
- [ ] Maestro: sign up, play against the computer, room with a code, messages
- [ ] A warning when the server is down or slow
- [ ] A way through the OWASP list by somebody else than the developer
- [ ] One restore at Neon, into a second branch

## Phase 8

- [ ] Download of one's own data, terms of use, daily numbers without names
- [ ] iPhone build
- [ ] The decision about WWE and IPL ([launch plan](docs/launch-plan.md#decide-this-first))

## Needed from you

| What | For | How long |
|---|---|---|
| `FIREBASE_API_KEY` on Render | Forgot password | 2 minutes |
| Your word to publish | Everything new since version 2.4.0 on the server | – |
| Two real phones | Voices on mobile data, Google, a link from WhatsApp | 20 minutes |
| `google-services.json` and a service account from Firebase | Notifications | 10 minutes |
| An address people may write to | Both stores | – |
| Accounts at Google Play and Apple | The stores | 25 dollars once, 99 dollars a year |
