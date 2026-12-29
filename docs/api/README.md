# The server's addresses and messages

Written by `npm run api-docs` from the server itself. Don't change this file by hand.

**With Postman:** *Import* → `retro-game.postman_collection.json`. Start a server of your own (`npm run dev`), send *POST /api/auth/register* or *login* once, and every other request is signed in. Don't try things out on the server people play on.

Answers are JSON. A mistake comes back as `{ "error": "a sentence for the player" }` and a `code` for the app (`invalid`, `not_allowed`, `unauthenticated`, `session_over`, `forbidden`, `not_found`, `conflict`, `gone`, `too_large`, `too_many_requests`, `unavailable`, `server_error`, `weak_password`), with 400, 401 (sign in again), 403, 404, 409, 410, 413, 429 (too often), 500 or 503 (starting, or closed for repairs). `requestId` is the number of the request in the server's log.

## General

| | Address | Signed in | |
|---|---|---|---|
| POST | `/api/crash` | no | A problem in the app, without a name |
| POST | `/api/handover` | no | Only between two servers of ours, during an update |
| GET | `/api/health` | no | Is the server alive? |
| GET | `/api/health/ready` | no | Is the database there as well? For looking after an update, not for constant checks |
| GET | `/api/lobby/:code` | yes | Which game does this room code belong to? |
| GET | `/api/meta` | no | What an app needs to start: games, rules, limits, ways to sign in, versions |
| GET | `/api/rooms/:code` | yes | A room of Raja Rani, before coming in |
| GET | `/api/rooms/:code/players` | yes | Who sits there, with their numbers |
| GET | `/api/stats` | yes | My numbers in every game |
| GET | `/api/voice/ways` | yes | How my voice finds its way (STUN, TURN) |

## Signing in

| | Address | Signed in | |
|---|---|---|---|
| POST | `/api/auth/apple` | no | Sign in with Apple’s answer. The name only comes along the first time |
| POST | `/api/auth/apple/start` | no | A question that Apple’s answer has to contain |
| POST | `/api/auth/forgot` | no | An email with a link for a new password |
| POST | `/api/auth/google` | no | Sign in with Google’s answer |
| POST | `/api/auth/google/start` | no | A question that Google’s answer has to contain |
| POST | `/api/auth/link` | no | What is this link from an email for? |
| POST | `/api/auth/link/use` | no | Use it: a new password, or an email that is confirmed |
| POST | `/api/auth/login` | no | Sign in with a name or an email |
| POST | `/api/auth/logout` | no | Sign out this phone |
| POST | `/api/auth/refresh` | no | The next access token, and the next refresh token; the old one is used up |
| POST | `/api/auth/register` | no | A new account |
| POST | `/api/auth/session` | yes | For an app that was just updated: its long token becomes a session |

## My account

| | Address | Signed in | |
|---|---|---|---|
| GET | `/api/me` | yes | My account, my settings and the rooms I am in |
| PUT | `/api/me` | yes | A new name |
| DELETE | `/api/me/apple` | yes | Disconnect the Apple Account |
| POST | `/api/me/apple` | yes | Connect an Apple Account |
| DELETE | `/api/me/config` | yes | Back to the usual rules |
| PUT | `/api/me/config` | yes | My rules for Raja Rani |
| POST | `/api/me/delete` | yes | Delete my account for good |
| PUT | `/api/me/display-name` | yes | What I want to be called, in any script |
| POST | `/api/me/email` | yes | Another email |
| DELETE | `/api/me/google` | yes | Disconnect Google |
| POST | `/api/me/google` | yes | Connect Google |
| PUT | `/api/me/password` | yes | A new password; every other phone is signed out |
| PUT | `/api/me/preferences` | yes | Language, sounds and so on |
| GET | `/api/me/sessions` | yes | The phones I am signed in on |
| POST | `/api/me/sessions/end` | yes | Sign one of them out ({ id }), or all others ({ others: true }) |

## Friends and invitations

| | Address | Signed in | |
|---|---|---|---|
| GET | `/api/social/` | yes | My friends, requests, invitations and news |
| POST | `/api/social/answer/:id` | yes | Answer a request |
| POST | `/api/social/ask/:id` | yes | Ask to be friends |
| PUT | `/api/social/avatar` | yes | My picture |
| PUT | `/api/social/block/:id` | yes | Block somebody, or not any more |
| POST | `/api/social/came` | yes | I came through a friend’s recommendation |
| DELETE | `/api/social/device` | yes | And not any more |
| PUT | `/api/social/device` | yes | This phone takes notifications |
| PUT | `/api/social/favourite/:id` | yes | A star for a friend |
| GET | `/api/social/find` | yes | Find a player: ?q=name or number |
| DELETE | `/api/social/friend/:id` | yes | End a friendship |
| DELETE | `/api/social/invite/:id` | yes | Take an invitation back |
| POST | `/api/social/invite/:id` | yes | Answer an invitation |
| GET | `/api/social/link` | yes | My link that recommends the app |
| POST | `/api/social/link` | yes | A link into the room I am in |
| GET | `/api/social/link/:token` | yes | What does this link lead to? |
| POST | `/api/social/link/:token` | yes | Follow it into the room |
| POST | `/api/social/play` | yes | Make a room and invite friends, by their account numbers |
| GET | `/api/social/player/:id` | yes | Somebody’s profile |
| PUT | `/api/social/privacy` | yes | Who may ask, invite and see me |
| POST | `/api/social/read` | yes | All news read |
| POST | `/api/social/report/:id` | yes | Report somebody |
| GET | `/api/social/reports` | yes | Reports, for the people in ADMIN_USERS |
| PUT | `/api/social/suspend/:id` | yes | Shut an account out or let it in again, for the people in ADMIN_USERS |

## Messages

| | Address | Signed in | |
|---|---|---|---|
| GET | `/api/chat/` | yes | My conversations: the last message, and how many I haven’t read |
| GET | `/api/chat/:id` | yes | What a friend and I have written, 30 at a time: ?before=the oldest one I have |
| POST | `/api/chat/report` | yes | Report something somebody wrote to me ({ message }) or at my table ({ game, code, no }) |

## Ratings and rankings

| | Address | Signed in | |
|---|---|---|---|
| GET | `/api/rank/` | yes | My XP, level, achievements, and rating and numbers in every game |
| GET | `/api/rank/:game` | yes | The ranking list of one game: ?of=friends or all |
| GET | `/api/rank/:game/last` | yes | What my newest match did to my rating |
| GET | `/api/rank/:game/results` | yes | My last 20 matches in a game |

## WWE Cards

| | Address | Signed in | |
|---|---|---|---|
| DELETE | `/api/wwe/cards/:id` | yes | Change or delete a card of mine |
| PUT | `/api/wwe/cards/:id` | yes | Change or delete a card of mine |
| DELETE | `/api/wwe/cards/:id/photo` | yes | The photo of a card of mine (send the picture itself) |
| PUT | `/api/wwe/cards/:id/photo` | yes | The photo of a card of mine (send the picture itself) |
| GET | `/api/wwe/photos/:id` | no | An uploaded photo |
| GET | `/api/wwe/rooms/:code` | yes | A room, before coming in |
| GET | `/api/wwe/sets` | yes | Card sets: all, one, a new one, change, delete |
| POST | `/api/wwe/sets` | yes | A card set of my own |
| DELETE | `/api/wwe/sets/:id` | yes | Card sets: all, one, a new one, change, delete |
| GET | `/api/wwe/sets/:id` | yes | Card sets: all, one, a new one, change, delete |
| PUT | `/api/wwe/sets/:id` | yes | Card sets: all, one, a new one, change, delete |
| POST | `/api/wwe/sets/:id/cards` | yes | A new card for my set |
| PUT | `/api/wwe/sets/:id/stats/:key` | yes | One stat of all cards of my set |

## Cricket Cards

| | Address | Signed in | |
|---|---|---|---|
| DELETE | `/api/cricket/cards/:id` | yes | Change or delete a card of mine |
| PUT | `/api/cricket/cards/:id` | yes | Change or delete a card of mine |
| DELETE | `/api/cricket/cards/:id/photo` | yes | The photo of a card of mine (send the picture itself) |
| PUT | `/api/cricket/cards/:id/photo` | yes | The photo of a card of mine (send the picture itself) |
| GET | `/api/cricket/formats` | yes | IPL and ODI, and my own sets |
| GET | `/api/cricket/photos/:id` | no | An uploaded photo |
| GET | `/api/cricket/players` | yes | The cricketers; only admins change them |
| POST | `/api/cricket/players` | yes | The cricketers; only admins change them |
| DELETE | `/api/cricket/players/:id` | yes | The cricketers; only admins change them |
| GET | `/api/cricket/players/:id` | yes | The cricketers; only admins change them |
| PUT | `/api/cricket/players/:id` | yes | The cricketers; only admins change them |
| DELETE | `/api/cricket/players/:id/photo` | yes | The photo of a cricketer (admins; send the picture itself) |
| PUT | `/api/cricket/players/:id/photo` | yes | The photo of a cricketer (admins; send the picture itself) |
| GET | `/api/cricket/rooms/:code` | yes | A room, before coming in |
| POST | `/api/cricket/sets` | yes | A set of cricketers of my own |
| DELETE | `/api/cricket/sets/:id` | yes | Card sets: all, one, a new one, change, delete |
| GET | `/api/cricket/sets/:id` | yes | Card sets: all, one, a new one, change, delete |
| PUT | `/api/cricket/sets/:id` | yes | Card sets: all, one, a new one, change, delete |
| POST | `/api/cricket/sets/:id/cards` | yes | A new card for my set |

## Paper Bingo

| | Address | Signed in | |
|---|---|---|---|
| GET | `/api/bingo/rooms/:code` | yes | A room, before coming in |

## Ace in Cards

| | Address | Signed in | |
|---|---|---|---|
| GET | `/api/ace/rooms/:code` | yes | A room, before coming in |

## Web pages

| | Address | Signed in | |
|---|---|---|---|
| GET | `/.well-known/apple-app-site-association` | no | Links belong to the iPhone app |
| GET | `/.well-known/assetlinks.json` | no | Links belong to the Android app |
| GET | `/auth/action` | no | Behind a link from an email |
| GET | `/auth/confirmed` | no | After confirming an email there |
| GET | `/auth/done` | no | After a new password on Firebase’s page |
| GET | `/delete-account` | no | Delete an account without the app |
| GET | `/get/:token` | no | A recommendation of the app |
| GET | `/i/:token` | no | An invitation into a room |
| GET | `/privacy` | no | What the app keeps |
| GET | `/terms` | no | The rules for everybody who plays |
| GET | `/wordmark.png` | no | The logo |

## Live messages (Socket.IO)

Connect with `{ auth: { token, app: '2.4.0' } }`. Every message is answered with `{ ok: true, … }` or `{ ok: false, error }`. After every change the server sends each player their own view: `room:state` for Raja Rani, `<game>:state` for the others. Voices don't go through Socket.IO.

| | The server listens to |
|---|---|
| Ace in Cards | `ace:again`, `ace:config`, `ace:create`, `ace:end`, `ace:join`, `ace:kick`, `ace:leave`, `ace:next`, `ace:play`, `ace:ready`, `ace:start`, `ace:sync`, `ace:voice:signal`, `ace:voice:status` |
| Cricket Cards | `cricket:again`, `cricket:config`, `cricket:create`, `cricket:end`, `cricket:join`, `cricket:kick`, `cricket:leave`, `cricket:pick`, `cricket:ready`, `cricket:start`, `cricket:sync`, `cricket:voice:signal`, `cricket:voice:status` |
| Every game | `presence` |
| Messages | `chat:read`, `chat:said`, `chat:say`, `chat:send` |
| Paper Bingo | `bingo:again`, `bingo:call`, `bingo:config`, `bingo:create`, `bingo:end`, `bingo:join`, `bingo:kick`, `bingo:leave`, `bingo:ready`, `bingo:sheet`, `bingo:start`, `bingo:sync`, `bingo:voice:signal`, `bingo:voice:status` |
| Raja Rani | `game:again`, `game:end`, `game:guess`, `game:next`, `game:start`, `room:config`, `room:create`, `room:join`, `room:kick`, `room:leave`, `voice:signal`, `voice:status` |
| WWE Cards | `wwe:again`, `wwe:config`, `wwe:create`, `wwe:end`, `wwe:join`, `wwe:kick`, `wwe:leave`, `wwe:pick`, `wwe:ready`, `wwe:start`, `wwe:sync`, `wwe:voice:signal`, `wwe:voice:status` |
