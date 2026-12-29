# Google Play and the App Store

One app, one code, one guide. Both stores ask for nearly the same, so it is done once and counts for both. Checked against
[Apple's guidelines](https://developer.apple.com/app-store/review/guidelines/) (as of 16 October 2026) and Google's policies on 29 December 2026.

## Decide this first: WWE and cricket

WWE and its wrestlers, "IPL", its teams and the cricketers own their names and likenesses. **Both stores refuse apps that use them
without permission** (Apple 5.2.1). The photo licences only cover the photographers. So there are two versions of the app:

| | Games | For |
|---|---|---|
| **Store version** (profile `store`) | Raja Rani, Paper Bingo, Ace in Cards | the stores |
| **Full version** | all five | friends who get the APK from you |

In the store version WWE Cards and Cricket Cards aren't hidden but really left out: no name, card or photo of theirs is in the file. Friends
with both versions can play the other three games together. Both versions are the same app for a phone, so one replaces the other. Which
games are left out stands in `eas.json` and in the script `aab:store` in `package.json`.

## What both stores ask for

| Asked for | Google Play | App Store | Where |
|---|---|---|---|
| Deleting the account in the app | yes | yes (5.1.1) | Settings, and the page `/delete-account` |
| A privacy page | yes | yes | Settings, and `/privacy` |
| Terms of use that forbid abuse | yes | yes (1.2) | sign-in page, Settings, and `/terms` |
| Blocking and reporting players | yes | yes (1.2) | every player's menu |
| A filter for insults | – | yes (1.2) | names, messages, room and card names (`server/src/platform/words.js`) |
| An address to write to | yes | yes (1.2) | `CONTACT_EMAIL` on the server. **Still missing** |
| *Sign in with Apple* next to Google | – | yes (4.8) | on iPhones and iPads |
| Leaving Apple's list when an account is deleted | – | yes | needs a key from Apple, step 4 below |
| Reasons for the microphone and photos | yes | yes | asked for at the first tap |
| A list of what is collected | *Data safety* | *App Privacy*, and in the app | the table below |
| Newest system | Android 16 (API 36) | built with Xcode 26 or newer | done; the build service has it |
| Pages of 16 KB in memory | yes | – | all 30 libraries of 2.5.0 fit |
| Encrypted connections only | yes | yes | `https://` only |
| No words about other phone systems | – | yes (2.3.10) | none in the app; keep them out of the texts too |

**You promise something in the terms:** reports are looked at within 24 hours. Apple expects it. So somebody in `ADMIN_USERS` has to look every day.
The terms are written in plain words by a developer, not by a lawyer. Have them checked before the launch.

## What only you can do

1. **Put the new server online.** The version online today knows neither Apple's sign-in nor the terms.
2. **On Render, under Environment:** `CONTACT_EMAIL`, `ADMIN_USERS`, `FIREBASE_API_KEY`. During the review use a paid plan: the free server sleeps, and a reviewer who waits a minute may give up.
3. **Two accounts:** [Google Play Console](https://play.google.com/console), 25 dollars once, and the [Apple Developer Program](https://developer.apple.com/programs/), 99 dollars a year.
4. **A key from Apple,** once you are a member: [developer.apple.com/account](https://developer.apple.com/account) → *Keys* → **+** → *Sign in with Apple* → choose Retro Game → *Register* → download the file. It can be downloaded only once, so keep it safe. Then on Render: `APPLE_TEAM_ID` (top right on that page), `APPLE_KEY_ID` (next to the key) and `APPLE_PRIVATE_KEY` (the whole text of the file). It is a secret: never send it to anybody, and never put it into the app.
5. **Google's button on iPhones** needs an ID of its own: [Google Cloud console](https://console.cloud.google.com) → *Google Auth Platform* → *Clients* → *Create client* → *iOS*, bundle ID `com.rajarani.game`. Put the client ID into `eas.json` under `store` → `env` as `GOOGLE_IOS_CLIENT_ID`. Without it iPhones have Apple's button, name and password, and no Google button. That is allowed.
6. **An account for the reviewers:** make one in the app, with a password you use nowhere else, and write both into the form.

## Google Play, step by step

1. Create the app: *Retro Game: Raja Rani & Bingo*, a game, free.
2. Build the bundle as [ANDROID_RELEASE.md](ANDROID_RELEASE.md) says, with this at the end:

   ```bash
   cd mobile && npm run aab:store
   ```

3. **App signing: choose "Use an existing key" and give Google `credentials/release.keystore`.** Then phones that have your APK can later update from the store. With a key made by Google they couldn't.
4. Pictures and texts: `store/google-play-phone`, `store/google-play-feature.jpg`, `store/google-play-icon.png`, [store/TEXTS.md](store/TEXTS.md).
5. Links: `https://raja-rani-game-r9p6.onrender.com/privacy` and `https://raja-rani-game-r9p6.onrender.com/delete-account`.
6. *Data safety* and the questions about age: tables below.
7. **A new personal account first needs a closed test** with [at least 12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465). Then ask for production.

## App Store, step by step

An iPhone app can't be built with the tools on this Mac. Expo's build service does it, with a free Expo account. Or install Xcode: the iOS
Simulator panel of this app leads through it. It needs a lot of room, and this Mac has about 22 GB free.

1. Build it. The command asks you to sign in to Expo and to Apple, and makes the certificates itself:

   ```bash
   cd mobile && npx eas-cli@latest build --platform ios --profile store
   ```

   The first time it creates a project at Expo and shows its `projectId`. Put that into `app.json` under `extra` as `"eas": { "projectId": "…" }`, or give it to Claude; it is no secret. Then start the command again.

2. Send it to TestFlight, Apple's app for testing:

   ```bash
   cd mobile && npx eas-cli@latest submit --platform ios --profile store
   ```

3. **Try it on a real iPhone before anything else,** because nobody has yet. In this order: opening, *Continue with Apple*, a room with an Android phone, the microphone question, voice both ways, voice with one of them on mobile data, a Bluetooth headset, a phone call in the middle, locking the screen, turning to the side when a match starts, deleting the account.
4. In [App Store Connect](https://appstoreconnect.apple.com): the pictures from `store/app-store-iphone` (6.9 inch) and `store/app-store-ipad` (13 inch), the texts, the privacy link, *App Privacy*, the age rating, and the reviewer's account.
5. Notes for the reviewer, to copy:

   > Retro Game is a set of party games. After signing in, open a game and tap "Play with computer": no second player is needed. Rooms with other players use a six-character code. Voice chat is only in rooms and only on while the player's own microphone button is on; nothing is recorded. Players can be blocked and reported from their menu, and reports are answered within 24 hours. The rupees in Raja Rani are points: they can't be bought or paid out.

6. *Submit for Review.*

## The questions of both stores

**What is collected.** Everything is sent encrypted, nothing is used for ads or tracking, nothing is sold, and it can be deleted. All of it is linked to the
account, except crash reports. The purpose is always *App functionality*.

| | Google's word | Apple's word |
|---|---|---|
| Username, name, player number | Name, User IDs | Name, User ID |
| Email address | Email address | Email Address |
| Messages to friends and at the table, kept for 24 hours | Other in-app messages | Emails or Text Messages |
| Voice while talking, passed on and never kept | Voice or sound recordings | Audio Data |
| A picture for a card of one's own (full version only) | Photos | Photos or Videos |
| Friends, invitations, blocks, reports | Other user-generated content | Other User Content |
| Games, wins, rating | Other actions | Gameplay Content |
| The phone's address for notifications, if allowed | Device or other IDs | Device ID |
| What went wrong when the app has a problem | Crash logs | Crash Data |

Google's Firebase sends the emails for us, which counts as a service provider and not as sharing.

**Age.** Chat and voice between players: yes. Content made by users: yes. Gambling: no. Simulated gambling: no, nobody bets anything. Buying in the
app: no. Ads: no. 13 and over is the simplest choice.

## What has been tested, and what hasn't

| | Android | iPhone |
|---|---|---|
| Install and open | emulator, 2.5.0; 2.5.1 not built yet | **not yet** |
| The project for Xcode: settings, rights, privacy list, icon | – | made and checked on 29 December 2026, not compiled |
| The app's code for the store version | made in the browser; the bundle itself not built yet | the code for iPhones is put together without an error, and has no wrestler, cricketer or IPL team in it |
| *Sign in with Apple*, deleting such an account | – | with a stand-in for Apple, in the browser and on the server; **never with Apple itself** |
| All games of the store version | browser | browser at iPhone and iPad sizes |
| Voice: everybody, one player, bad lines | emulator and browser; **not yet on real phones with mobile data** | the iPhone part compiles and carries sound in a test on the Mac; **never on an iPhone** |
| Android and iPhone in one voice chat | – | **not yet** |
| Background, screen lock, a phone call | emulator, except the call | **not yet** |
| Updating from an older version | emulator | first version |

On iPads everything works, but the tables of Raja Rani and Ace are drawn small on the large screen.
