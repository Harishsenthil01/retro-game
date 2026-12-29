# Retro Game: implementation status

Checked on 29 December 2026, app version 2.5.0 (build 12), commit `c10d316` plus the changes that aren't published yet (see *Waiting to be published*). What comes next: [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).

This file says what really exists, what is half done and what doesn't exist. Nothing is listed as finished because it was once talked about: every line under A was run. **Update it whenever something here changes.**

## In short

| | Features |
|---|---|
| **A. Implemented** | 5 games, sign-in, Google, 3 languages, playing with friends, on one phone and against computers with 3 levels, friends, online status, invitations and links, profiles with avatars, a rating and ranking for every game, levels and achievements, private messages and table talk, a list of signed-in phones, voices, coming back after a lost connection, own cards, Android app |
| **B. Partly implemented** | Emails for a forgotten password, notifications while the app is closed, links for people without the app, iPhone app, the website, voices on every network |
| **C. Not implemented** | Matchmaking, 15 levels, computers at online tables, spectators, tournaments, Redis, a store for pictures, LiveKit, moving to another host or database |

**How it was proved.** The letters are used in the tables below.

| | Kind of proof | When |
|---|---|---|
| **T** | Automatic tests: 915 of 915 pass (`npm test`) | 29 December |
| **S** | The app on real screens in a browser at phone size, with up to 4 phones in one room | 29 December |
| **E** | The app 2.5.0 on the Android emulator: the finished APK up to the sign-in page, the rest in a test build of the same code | 29 December |
| **O** | The online server was asked | 28 and 29 December |
| **R** | Two or more real phones | **not done by the developer: this needs you** |

## Your list, answered

| From your list | What the project really has |
|---|---|
| React Native, Node.js on Render, PostgreSQL on Neon | Yes, all three, and online (O) |
| Redis | No. Nothing needs it today (see C) |
| Centralized image storage | No. The built-in pictures are in the app, uploaded ones in PostgreSQL |
| Android application | Yes: 2.5.0, signed, `retro-game-2.5.0.apk` |
| iOS application | Prepared, never built. It takes Xcode or Expo's build service, and an Apple Developer account |
| Shared login and account | Yes |
| Google authentication | Yes. The client ID is set up and online. Not tried on a real phone yet |
| Email requirement | Yes, in the app, on the server and on the old website |
| Forgot Password | Built and tested, but **off online** until Firebase's key is on Render |
| English, Tamil, Hindi | Yes, every text |
| Play with Friends, Play with Computer | Yes, in all five games |
| Number of computers, difficulty levels | Yes, in all five games: 1 to 7 (Raja Rani 2 to 9), easy, medium, hard |
| Friends, invitations, private rooms, profiles, online presence | Yes |
| Voice communication | Yes, with WebRTC and a way over our own server, not with LiveKit |
| Separate game ratings | Yes, since 29 December |
| Text chat | Yes, since 29 December: private messages and table talk |
| Matchmaking | No. The design is written ([MATCHMAKING_DESIGN.md](docs/MATCHMAKING_DESIGN.md)) |
| Leaderboards | Yes, since 29 December: one for every game |
| The duplicate card in Ace | Fixed on 25 December and tested since (T) |

---

## A. Already implemented

### The five games

All five have rooms with friends, one phone passed around, and computers. The server deals, checks every move and works out the results.

| Game | Where | Works today | Missing | Proof | Next |
|---|---|---|---|---|---|
| **Raja Rani** | App: `mobile/src/games/raja-rani/`, `mobile/src/components/room/`, `app/(app)/room/`. Server: `server/src/rooms.js`, `server/src/game/` | 3 to 10 players, own roles and amounts, three rules for a wrong guess, ₹0 when the time runs out | – | T `engine`, `raja-*`, `rounds`, `multiplayer`; S in Tamil | Keep |
| **WWE Cards** | App: `mobile/src/games/wwe/`. Server: `server/src/games/wwe/` | 2 to 8 players, up to 52 cards, 150 wrestlers with photos, card sets of your own | – | T `wwe*`, `originals`, `card-rounds*`; S in Hindi | Keep |
| **Paper Bingo** | App: `mobile/src/games/bingo/`. Server: `server/src/games/bingo/` | 5 × 5 to 8 × 8, sheet by hand or at random, *Ready*, private sheets | – | T `bingo*`; S | Keep |
| **Ace in Cards** | App: `mobile/src/games/ace/`. Server: `server/src/games/ace/` | 2 to 8 players, penalty cards that move on and are won back. Whoever has the Ace of Spades starts with any card, and the first turn can be cut like every other. No computer leads again with a card that has just been cut | – | T `ace*`; S in English and Tamil, and on one passed phone | Keep |
| **Cricket Cards** | App: `mobile/src/games/cricket/`. Server: `server/src/games/cricket/` | IPL and ODI apart, real figures, stars and dots, player manager, sets of your own. A 0 can't be called and never wins. Figures checked again on 29 December | Figures that no source has show N/A, such as many ODI strike rates | T `cricket*`; S in English and Hindi | Keep |

The full report of each game is in `docs/testing/`. Paths that begin with `app/` are in `mobile/src/app/`, and names in the column *Proof* are files in `server/test/`.

### Account and settings

| Feature | Where | Works today | Missing | Proof | Next |
|---|---|---|---|---|---|
| **One account for all games** | `server/src/auth.js`, `server/src/db.js`, `mobile/src/state/auth.js`, `mobile/src/app/login.js` | Name or email with a password, sign out, new name, new password. Passwords with Argon2id | – | T `accounts`, `sign-in`; S; O | Keep |
| **Signed-in phones** | `server/src/sessions.js`, `platform/passwords.js`, `mobile/src/lib/api.js`, `app/(app)/phones.js` | A token for 15 minutes and one for renewing it that is good once. A copied one ends the session. A list in the settings, with *Sign out* for each phone. Older apps keep working | – | T `sessions`, `phone-session`; S in three languages; app 2.4.0 tried with it | Publish |
| **Google sign-in** | `server/src/google.js`, `mobile/src/platform/auth/GoogleAuthService.*` | New account, the same person next time, connect and disconnect in the settings. The server checks Google's answer | – | T `sign-in` (with a stand-in for Google); O: switched on | Try it on a real phone (R) |
| **Sign in with Apple** | `server/src/apple.js`, `mobile/src/platform/auth/AppleAuthService.*`, `AppleButton.*` | On iPhones: a new account, the same person next time, connect and disconnect, a hidden email, and leaving Apple's list when the account is deleted | Apple's key (`mobile/STORES.md`, step 4) | T `sign-in`, B with a stand-in. **Never with Apple itself, never on an iPhone** | A TestFlight build |
| **Terms, filter for names** | `server/src/platform/terms.js`, `words.js` | Terms in three languages, on the sign-in page and in the settings. Insults are refused as names, and covered in messages, room and card names | A lawyer's look | T `sign-in`, `language` | – |
| **Store version** | `mobile/metro.config.js`, `eas.json`, `mobile/store/` | Without WWE and Cricket Cards; pictures and texts for both stores | A build | B; the iPhone code was searched for names and photos: none | `npm run aab:store`, EAS |
| **Email is required** | `server/src/auth.js`, `login.js`, `client/src/screens/Auth.jsx` | No new account without one. Older accounts keep working | – | T; S; O | Keep |
| **Delete the account** | `server/src/app.js` (`/me/delete`), `/delete-account` | In the app and on a web page. Everything about the person is gone | – | T `delete-account`; O: the page | Keep |
| **English, Tamil, Hindi** | `mobile/src/platform/language/` | Every text in all three. Kept in the account. The sign-in page is always English | – | T `language`; S in all three | Keep |
| **Settings** | `mobile/src/app/(app)/settings.js`, `mobile/src/platform/settings/` | Language, sounds, music, vibration, level of the computers, who may ask and see you | – | T `sign-in` (settings come along) | Keep |

### Playing together

| Feature | Where | Works today | Missing | Proof | Next |
|---|---|---|---|---|---|
| **Private rooms** | `server/src/platform/rooms.js`, `server/src/rooms.js`, `app/(app)/*/room/` | Create, join by code, lobby, the host sets the rules and removes players | – | T; S in all five games | Keep |
| **Friends** | `server/src/social/`, `mobile/src/platform/social/`, `app/(app)/people.js`, `player/` | Find, ask, accept, refuse, remove, block, report, favourites, *played with* | – | T `social`; S | Keep |
| **Who is online** | `server/src/social/presence.js` | Green dot, which game, last seen. Everybody can hide it | – | T `social`; S | Keep |
| **Game invitations** | `server/src/social/index.js`, `tokens.js`, `mobile/src/platform/social/Ringing.js` | One tap on a friend makes a room. A banner, *Join*, take back, too late, full | Only while the app is open (see B2) | T `social`; S in all five games | B2 |
| **Invitation links** | `mobile/src/platform/social/links.js`, `app/i/[token].js`, `server/src/platform/pages.js` | WhatsApp and others. Opens the room without a code. Ends after 24 hours | People without the app (see B3) | T `social`; S; E | B3 |
| **Profiles and avatars** | `app/(app)/account.js`, `picture.js`, `player/[id].js`, `mobile/assets/avatars/` | 40 pictures in 3D, games, wins and numbers of every game | – | T `social`, `totals`; S | Keep |
| **One contract for all games** | `server/src/platform/contract.js`, `play.js` of every game | Start, moves, turns, end, winner, results, writing down and reading again. A game that lacks something can't be registered | – | T `contract`: whole matches of all five games | Keep |
| **Rating for every game** | `server/src/platform/rating.js`, `gameStore.js` | Own rating, wins, losses, draws, win rate, streaks. Only online matches count, and only the server calculates | – | T `ranking`; S in all five games | Publish |
| **Ranking lists and results** | `server/src/ranking/`, `mobile/src/app/(app)/ranks/` | Friends, everybody, my last 20 matches (90 days). One can leave the public list | – | T `ranking`; S in three languages | Publish |
| **XP, level, achievements** | `server/src/ranking/awards.js`, `mobile/src/platform/ranking/` | Level on the profile, 12 medals, news after a match | – | T `ranking`; S | Publish |
| **Display name, account status** | `server/src/auth.js`, `mobile/src/platform/RenameSheet.js` | A second name in any script. People in charge can suspend an account | A page for suspending | T `ranking`; S | Publish |
| **Computers** | `mobile/src/platform/computer/`, `mobile/src/games/*/computer/`, `mobile/art/avatars/` | Choose how many and how good. Nine robots in 3D as their faces. They know only what a player in their seat would know. Also without internet | – | T `computer`, `raja-computers`; S in all five games | Keep |
| **One phone passed around** | `mobile/src/games/*/local/`, `mobile/src/app/offline/`, `mobile/src/db/` | All five games, without internet. Saved on the phone in SQLite | – | T `*-phone`, `phone-db`; S for Ace | Keep |
| **Private messages** | `server/src/chat/`, `mobile/src/state/chat.js`, `platform/chat/`, `app/(app)/chat/` | Between friends, for 24 hours. Unread ones are counted, unsent ones can be sent again, words are filtered, messages can be reported or switched off | A notification with the app closed (B2) | T `chat`, also over a real PostgreSQL connection; S with two phones, in English and Hindi | Publish |
| **Table talk** | the same | In every online room and match: eight ready sentences in everybody's language, or a line of one's own | – | T `chat`; S in all five games, in English and Tamil | Publish |
| **Voices** | `mobile/src/platform/voice/`, `mobile/modules/voice-relay/`, `server/src/voice.js`, `voiceRelay.js`, `ice.js` | To everybody or to one player, in all five games. From phone to phone, or over the game server when there is no direct way | See B7 | T `voice`, `voice-iphone`; emulator on 27 December | B7 |

### Server and safety

| Feature | Where | Works today | Missing | Proof | Next |
|---|---|---|---|---|---|
| **Live connections** | `server/src/app.js` | Socket.IO, packed messages, limits against floods | – | T `server`, `nonsense`; O | Keep |
| **Matches survive a crash** | `server/src/platform/rooms.js`, `server/src/rooms.js` | Every move is saved within a quarter of a second. Killed in the middle of five matches, the server brings all of them back with every card in its place | – | T `crash` | Publish |
| **Which app may play, repairs** | `server/src/platform/versions.js`, `mobile/src/platform/NewVersion.js` | Old apps are asked to update, a newer one is mentioned, and "Back soon" during repairs. Offline games always work | Apps up to 2.4.0 only show a sentence | T `versions`; S in three languages | The next APK |
| **Gone and back again** | `server/src/platform/absence.js` | The match waits 60 seconds, then goes on without the player. Nobody plays for them | – | T `absence`, `restore` | Keep |
| **Updates without losing matches** | `server/src/platform/handover.js` | The old server hands its rooms to the new one | – | T `server`; O: a room was kept on 28 December | Keep |
| **Card and player manager** | `server/src/games/wwe/store.js`, `server/src/games/cricket/store.js`, `sets.js` | Own cards and photos. Admins for the cricketers. The 150 wrestlers can't be changed | – | T `wwe`, `originals`, `cricket`, `cricket-sets` | Keep |
| **Separate modules** | `server/src/` | One program of parts that don't reach into each other | – | T `structure` | Keep |
| **Addresses for developers** | `docs/api/`, `server/scripts/api-docs.mjs` | All 108 web addresses and 71 live messages, also for Postman | – | T `structure`; every request sent once | `npm run api-docs` after a new one |
| **Crash reports** | `server/src/db.js` (`crash_reports`), `mobile/src/lib/crashes.js` | The app sends them, without a name | No page to read them, only the database and Render's log | T `server` (the address answers) | Later |

---

## B. Partially implemented

### B1. Forgot password by email

- **Where:** `server/src/firebase.js`, `server/src/auth.js`, `server/src/platform/pages.js`, `mobile/src/platform/auth/Sheets.js`
- **Works:** the whole way, in the app and on the server, also against Firebase's own test tool. Firebase is set up.
- **Missing:** the key. The online server answers `"email": false` and "Email isn't available yet".
- **Proof:** T `sign-in`, S. No real email has been sent yet.
- **Next:** you add `FIREBASE_API_KEY` on Render, then try it with your own address. About two minutes.

### B2. Notifications while the app is closed

- **Where:** `server/src/social/push.js`, `mobile/src/platform/social/notifications.js`
- **Works:** texts in three languages, and sending through Firebase. Without the set-up nothing is sent, and invitations wait in the app.
- **Missing:** `google-services.json` in the app, `FCM_SERVICE_ACCOUNT` on Render, and a new APK.
- **Proof:** T `social` with a stand-in for Firebase. Never tried on a phone.
- **Next:** two files from your Firebase project, then an APK. The steps are in `README.md`, *Friends*.

### B3. Links for people who don't have the app

- **Where:** `server/src/platform/pages.js` (`/i/…`, `/get/…`), `mobile/src/platform/social/links.js`
- **Works:** the page. The invitation is kept through signing up, and through installing from Google Play.
- **Missing:** the app is in no store, and none of `PLAY_STORE_URL`, `APP_STORE_URL` and `APK_URL` is set. So the page only says "Ask your friend to send you the app as well" (O).
- **Proof:** T `social`. Installing from a store can't be tried before the app is in one.
- **Next:** decide where people get the app, for example a download address for the APK.

### B4. iPhone app

- **Where:** `mobile/app.json`, `mobile/app.config.js`, `mobile/eas.json`, `mobile/modules/voice-relay/ios/`
- **Works:** the same code as Android. Name, permissions, rights and privacy details are filled in, Apple's sign-in is there, and the project for Xcode can be made without an error (29 December 2026).
- **Missing:** it was never built. There is no Xcode on this Mac.
- **Proof:** T `voice-iphone`, for one part only.
- **Next:** an Apple Developer account, then a build with Expo's service and TestFlight. The steps for both stores are in `mobile/STORES.md`.

### B5. Ranking lists

Finished on 29 December 2026, see A.

### B6. The website at the server's address

- **Where:** `client/`
- **Works:** Raja Rani in a browser.
- **Missing:** the other four games, voices, friends and languages. It is the first version of the project.
- **Proof:** O: it opens. Not tested again for this list.
- **Next:** decide: replace it with the web version of the app, make it a page about the app, or leave it.

### B7. Voices on every network

- **Where:** as in A
- **Works:** in tests and on the emulator, with and without a direct way. Everybody needs app 2.3.0 or newer.
- **Missing:** a trial between real phones on mobile data. Voices over the server may use 3 GB a month, about 50 hours of one person talking to two others.
- **Next:** try it with two friends. If the 3 GB get tight, Cloudflare's free service: the code for it is there, two settings are missing.

### B8. Ready for the stores

- **Works:** privacy page, deleting an account, a signed Android build, the texts in `mobile/STORES.md`.
- **Missing:** `CONTACT_EMAIL` on Render (both stores ask for an address), a developer account at each store, and the listing itself.
- **Next:** choose an address that may be public.

---

## C. Not implemented

Searched for in the whole code and not found. "Recommended" is the developer's opinion.

| Feature | What is there to build on | Recommended |
|---|---|---|
| **Matchmaking with strangers** | Rooms can be made and joined by the server (`social/index.js`) | Later: it needs enough people online at the same time, and ratings |
| **Match history round by round** | How a match ended is kept for 90 days. Its course isn't: you had that removed on purpose ("we can remove the history") | Only if you want it back |
| **Redis** | – | Not now. It is for several servers at once. This one uses 130 MB of 512 MB with 50 phones, and its rooms live in its memory (`docs/server-report.md`) |
| **Cloud store for pictures** | Uploaded photos are in PostgreSQL, at most 400 KB each | When there are many own cards. The built-in photos stay in the app, so they work without internet |
| **LiveKit** | Voices already work without it | No: free only for about 16 hours of play a month, and it can't run on Render ([stack-decision.md](docs/TECHNICAL_DECISIONS.md)) |
| **NestJS, Prisma, Jest** | Express, SQL and Node's own tests do the same work | No. [Why](docs/TECHNICAL_DECISIONS.md) |
| **TypeScript** | Expo and Node read it as it is | For new files, if you agree |
| **Another host or database** | The server runs on any host with Node and WebSockets (`Dockerfile`) | When about 50 people play at the same time |
| **Download of one's own data** | Everything about a person is found by their account number, as for deleting it | For the public launch |
| **Daily numbers** (active players, popular games) | Results pass through one place | For the public launch, without names |
| **Backups by themselves** | Neon goes back 6 hours, and keeps one snapshot by hand | For the public launch |
| **Terms of use** | The privacy text | For the public launch |
| **Tournaments** | The server can make rooms, and results pass through one place | Later |
| **Automatic tests on GitHub** | `.github/workflows/tests.yml` is written, and its steps were tried here in a fresh copy | They run from the next upload on |

---

## Waiting to be published

**The online server is still the one of version 2.4.0.** The app 2.5.0 works with it, but what needs the new server isn't there yet: messages, table talk, signed-in phones, rankings, and the new rules and figures in *online* rooms. On one phone and against computers everything is new already.

Tested and on this Mac only: short tokens and the list of signed-in phones, messages and table talk, the new start of a round in Ace, the 0 in Cricket Cards and the corrected figures, ratings, rankings, levels and achievements, matches that survive a crash, a database that is left alone when nobody plays, the pages for updates and repairs, clearer texts in the sign-in boxes, stars and red lines for required fields, more room for *Create account*, and the page that leads back into the app after a new password (`/auth/done`).

## Noticed on the way

- `npm audit`: the server's packages have no known hole. In the app's packages it reports 10 (2 high). `node-forge` and `minimatch` belong to the tools that build the app. `css-what` and `domutils` come with `react-native-svg` for a function that the app doesn't use. Worth renewing with the next build.
- In Raja Rani in Tamil, the short message "your card has changed" lies over the row of roles for a moment.

The stages, the costs and your decisions are in [docs/launch-plan.md](docs/launch-plan.md).

## Recommended order

1. The key on Render (B1), then publish what is waiting.
2. Voices and Google on real phones (B7, A).
3. Notifications (B2), and an address where people get the app (B3).
4. Matchmaking and filling up rooms ([DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md)).
5. The iPhone app when there is an Apple account.
6. Redis, a picture store and another host only when many people play at the same time.

## Rules for working on this project

1. Don't assume that something exists because it was talked about: look here, then in the code.
2. Don't build again what works, and don't change the rules of a game unless asked.
3. Keep accounts and results: the databases only grow by new steps.
4. Fix faults before adding things.
5. A feature moves to A only after it was run, and this file says how.
