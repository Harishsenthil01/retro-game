# Retro Game: launch plan

29 December 2026, for version 2.5.0. What has to be there when, where everything runs, what it costs, and what only you can decide. What exists today is in [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md).

**The three stages**

| Stage | Who | How they get the app |
|---|---|---|
| **1. First launch** | Friends and testers, up to about 50 at the same time | You send them the APK |
| **2. Public launch** | Anybody | Google Play, later the App Store |
| **3. Later** | – | – |

## Decide this first

**WWE, IPL and the players' names and pictures.** The photos are free to use as far as the *photographers* are concerned. The names, logos and faces belong to WWE, the BCCI, the teams and the people themselves. Both stores refuse apps that use them without permission, and the owners can ask for the app to be taken down. That is the biggest risk of the public launch, bigger than any missing feature. The choices: get permission, or publish a version without these two games, or with invented wrestlers and players. Raja Rani, Paper Bingo and Ace in Cards don't have this problem. This is a developer's view and no legal advice.

## 1. Every point of your list, sorted

| Point | Today | Needed for | Next step |
|---|---|---|---|
| **Google sign-in, linking accounts** | There | 1 | Try it on a real phone |
| **Password by email, confirming an email** | Built, off online | **1** | You: `FIREBASE_API_KEY` on Render |
| **Sessions** | **New on 29 December:** tokens for 15 minutes, a list of signed-in phones, signing one out from another | 1 | Goes online with the next upload |
| **Deleting the account, privacy settings** | There, also on a web page | 1 | – |
| **Download of one's own data** | Not there | 2 | Small: one button in the settings |
| **Invitations: running out, taking back, no doubles** | There | 1 | – |
| **Coming back after a lost connection** | There | 1 | – |
| **Matches survive a crash of the server** | **Fixed today** (section 2) | **1** | Goes online with the next upload |
| **Which app versions may play, repairs** | **New today** (section 5) | **1** | Works from the next APK on |
| **Statistics for every game** | There, on the profile | 1 | – |
| **Ranking lists, a rating for every game** | **New on 29 December** | 2 | Goes online with the next upload |
| **Match history** | How each match ended is kept for 90 days, its course isn't, because you asked for that | your decision | See section 8 |
| **Anti-cheat** | Forbidden, late and double moves are refused by the server, and nobody is sent a hidden card. Friends who tell each other their cards can't be noticed | 1 | Enough while there are no rankings with prizes |
| **Private messages, table talk** | **New on 29 December.** Messages for 24 hours, only between friends, with a word filter, blocking and reporting | 1 | Goes online with the next upload |
| **Notifications** | In the app: there. With the app closed: built, not set up | 2 | Two files from Firebase, then a new APK |
| **Crash reports** | There, without names | 1 | A page to read them: 2 |
| **Active users, popular games, finished matches** | Not counted together | 2 | Totals per day, without names. The privacy text has to say it |
| **Speed and errors of the server** | One line an hour in Render's log | 2 | A notice to you when it is down |
| **Backup** | 6 hours back at Neon, nothing of our own | 1 by hand, 2 by itself | Section 6 |
| **Text size, readable controls** | Texts follow the phone's text size, except 12 in Ace. Buttons have names for screen readers. "Less movement" is respected | 2 | One check of all pages with very large letters. Not done yet |
| **English, Tamil, Hindi** | Complete | 1 | – |
| **Tournaments** | Not there | 3 | Nothing in the way: rooms can be made by the server, and every result passes through one place (`gameStore.js`, `totals.js`) |
| **Terms of use, rules for names and voice** | Privacy text, blocking and reporting are there. No terms | 2 | A short text that every new player accepts |
| **Children** | The app offers pictures for children, and voices | 2 | Have it checked: Google Play has its own rules for apps for children, and data protection laws, India's too, treat them differently |

## 2. Matches that survive everything

You asked for this especially, so it was tried for real: five matches at once, one of every game, and then the server process was killed without warning.

**Before:** a running match was saved every 5 seconds. After the crash, two cards that had been played in Ace were back in the hands, and Bingo had forgotten a number. That was a real fault.

**Now:** every move is saved within a quarter of a second. After the crash all five matches went on exactly where they were. It writes practically the same amount as before (577 KB instead of 558 KB for five matches in 50 seconds).

| Your rule | How it is kept | Tested in |
|---|---|---|
| The round can be brought back | The whole match is saved after every move | `crash.test.js` |
| The cards stay as dealt | Every hand compared before and after | `crash.test.js` |
| Played cards don't come back | The same, in all five games | `crash.test.js` |
| No turn happens twice | Every turn has a number. A move for an old number is refused | `crash`, `nonsense` |
| The clock goes on by the rules | After a start of the server, whoever has the turn gets the full time, and everybody has 60 seconds to come back | `absence`, `restore` |
| A player loses the connection | The match waits 60 seconds. Nobody plays for them | `absence` |
| An update of the server | The old one hands its matches to the new one | `server.test.js` |

What remains: a crash in the very quarter of a second after a move can still undo that one move, for everybody alike. No card is doubled by it.

## 3. Where everything runs

This project has no note of an earlier decision to leave Render and Neon. If there was one, tell me what the reason was.

| | Server | Database | Pictures |
|---|---|---|---|
| **Development** (your Mac) | Node, started by hand | A small one in a folder (PGlite) | In the app |
| **Today, and for stage 1** | Render, free, Singapore | Neon, free | Built-in ones in the app, uploaded ones in Neon |
| **Stage 2** | Render *Starter*, or any host with Node 20 and WebSockets | Neon *Launch*: 7 days back instead of 6 hours | R2 once there are many uploads |
| **Stage 3** | A larger one, then several with Redis | The same, larger | R2 |

**Move on when one of these happens:** more than about 50 people at the same time; Render's 5 GB or Neon's 100 hours are more than 70 % used in a month; or you hand the app to a store (its testers shouldn't wait for a sleeping server).

**Moving is prepared.** The server needs `DATABASE_URL` and `JWT_SECRET` from the old one. The app needs the new address, so it needs an update; section 5 is there for that. A domain of your own, set before the public launch, would make every later move invisible: about 10 to 15 dollars a year.

**Fixed today:** the server asked the database five small questions every 10 minutes, day and night. Each one kept it awake for 5 minutes. By calculation that alone was about 79 of the 100 free hours a month, and at 100 Neon stops the database until the next month. Now an empty server asks twice a day. (Calculated with Neon's smallest size, not read from your account.)

## 4. Pictures

| Pictures | Where | Size | Plan |
|---|---|---|---|
| Wrestlers, cricketers, flags, avatars | In the app | 9.5 MB together | They stay. They show at once, also without internet, and cost nothing |
| Team logos | Drawn by us, in the app | – | They stay |
| Google profile pictures | At Google, only the address is stored | – | They stay |
| Photos for own cards | PostgreSQL, at most 400 KB each | Neon has room for 1 GB | Move to R2 before 1,000 photos |

You want no pictures in PostgreSQL. That is right for a large app, but today it would only add another account and another key for a handful of photos. The way there is short, because every photo already has its own address (`/api/<game>/photos/<id>`), and only the two stores behind it have to change: `server/src/games/wwe/store.js` and `server/src/games/cricket/store.js`. PostgreSQL then keeps the number, the owner, the type and the size. Cloudflare R2 fits best: 10 GB free, and sending pictures out costs nothing.

## 5. Updates and repairs

New today, set on Render under *Environment*:

| Setting | Example | What happens |
|---|---|---|
| `APP_NEWEST` | `2.5.0` | Older apps show one line on the home page: a new version is here |
| `APP_LEAST` | `2.4.0` | Older apps can't enter rooms any more and are asked to update. Running matches are finished |
| `MAINTENANCE` | `1` | "Back soon". Nobody gets in, and all matches wait in the database, for up to 24 hours |
| `APK_URL`, `PLAY_STORE_URL`, `APP_STORE_URL` | an address | Where the button *Get the new version* leads |

Games on one phone and against the computer always work. Apps up to 2.4.0 don't have these pages yet: they show the server's sentence "This version of the app is too old to play online" when somebody wants to enter a room. **So the next APK should be out before many people have the app.**

## 6. Backup, and what to do in an emergency

| What happens | What to do |
|---|---|
| The server crashes | Nothing. Render starts it again, and the matches come back (section 2) |
| A new version is bad | Render → *Events* → the last good one → *Rollback* |
| Data were lost less than 6 hours ago | Neon → *Backup & Restore* → choose the time before it |
| Data were lost earlier | Only from a snapshot |

- **Stage 1:** make a snapshot at Neon by hand before every upload. The free plan keeps one.
- **Stage 2:** Neon *Launch* goes back 7 days and makes snapshots by itself.
- **Not tried yet:** a restore at Neon. It needs your account. It should be tried once before the public launch, into a second branch, without touching the real data.

## 7. What it costs

Prices read on 29 December 2026 on the pages of the companies, without tax.

| Service | Stage 1 | Stage 2 | Needed? |
|---|---|---|---|
| Server: [Render](https://render.com/pricing) | $0 (512 MB, 5 GB a month) | $7 a month, then $0.15 for every GB beyond 5 | Yes |
| Database: [Neon](https://neon.com/pricing) | $0 (1 GB, 100 hours, 5 GB a month) | by use: about $7 to $20 a month for one small database | Yes |
| Sign-in emails: [Firebase](https://firebase.google.com/pricing) | $0 (150 password emails a day) | $0 | Yes |
| Notifications: Firebase | $0 | $0 | Stage 2 |
| Voices: our server, or [Cloudflare](https://developers.cloudflare.com/realtime/sfu/pricing) | $0 | $0 up to 1,000 GB a month | Cloudflare for stage 2 |
| Pictures: [R2](https://developers.cloudflare.com/r2/pricing/) | – | $0 up to 10 GB | When there are many photos |
| Redis: [Upstash](https://upstash.com/pricing/redis) | – | – | Only with several servers: $0 to $10 a month |
| LiveKit: [prices](https://livekit.io/pricing) | – | – | No: 5,000 free minutes, then $50 a month, and voices already work |
| [Google Play](https://support.google.com/googleplay/android-developer/answer/6112435) | – | $25 once | Stage 2 |
| [Apple](https://developer.apple.com/support/enrollment/) | – | $99 a year | For iPhones |
| Own domain | – | about $10 to $15 a year | Recommended |
| **Together** | **$0** | **about $15 to $30 a month, and $25 once** | |

## 8. Your decisions

1. **WWE and IPL** in the stores: permission, without them, or with invented people?
2. **Match history:** how each match ended is kept for 90 days now. Do you want every round of it as well? You had that removed.
3. **Who is it for?** If children are meant, their rules apply from the first day.
4. **An address people can write to.** It will be public.
5. **Where do friends get the app?** One fixed address for the newest APK would make invitations and updates work by themselves.

## 9. The order

1. **You:** the key for the emails on Render.
2. Put the new server online. The APK 2.5.0 is built; it has the update page, so it should be the first one you give to many people.
3. Try it on two or three real phones: Google, voices on mobile data, a link from WhatsApp.
4. For the stores: decisions 1 to 4, then own data, terms, notifications, daily numbers, backups by themselves.
5. Later: tournaments.
