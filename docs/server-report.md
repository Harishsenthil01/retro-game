# The game server, checked in ten points

27 December 2026, for version 2.3.0. Everything here was measured or tried, not guessed. "Small server" means: slowed down to 4 of every 100 milliseconds of a fast Mac, about what Render's free plan gives.

## In short

| Question | Answer |
|---|---|
| Why did friends not hear each other? | Many mobile networks don't let two phones reach each other directly. The way around it, over the game server, only went online on **27 December 2026 at 0:48**, and only app 2.1.0 or newer knows it. Before that, friends on such networks had to stay silent to each other. |
| What else made voices hard to hear? | On Android they use the volume for *calls*, which was at 3 of 15 on the test phone. The loudspeaker is taken back by Android after six quiet seconds, and headphones were ignored. All three are fixed in app 2.3.0. |
| What was the biggest risk? | **Data.** Render's free plan includes 5 GB a month and, without a card, stops *all* free services of the account beyond that. One long Cricket match with five phones used up to 68 MB, one voice over the server more than 50 MB an hour for each listener. Now a match uses about a fifth and a voice about half, and voices can't use more than 3 GB a month. |
| Does the free server suffice? | Yes, for about 8 to 10 rooms at once. It used 111 MB of its 512 MB with 50 phones playing and 10 people talking. |

## 1. What the server is, and what it needs

One Node program: website, API and live connections in one, plus a PostgreSQL database outside (Neon). 57 addresses, about 60 kinds of live messages, and `/voice`.

| | |
|---|---|
| Memory after the start | 92 MB |
| 10 phones, 2 matches, 2 people talking | 106 MB at most |
| 50 phones, 10 matches, 10 people talking | 130 MB at most |
| Processor in that case | about 2 % of a fast core |

On this Mac the program needs far more memory (up to 1 GB). That is the built-in test database, which isn't used online.

## 2. Settings, and what ties it to Render

Only four things know about Render, and all of them do nothing elsewhere: `RENDER_EXTERNAL_URL` (staying awake, handing over), `RENDER` (whose address a visitor has, the voice allowance), `render.yaml`, and the address built into the app (`extra.serverUrl` in `mobile/app.json`). To move, the server needs `DATABASE_URL` and `JWT_SECRET` from the old one, and the app the new address.

New: `VOICE_GB`, the gigabytes a month that voices may use over the server (3 on Render, no limit elsewhere).

## 3. Memory

No leak. 12 people came, opened rooms, talked and left, 240 times: 27.2 MB of live memory after 20 visits, 27.6 MB after 240. What is left behind are rooms whose people may come back, and they close by themselves after ten minutes.

## 4. Processor, and who has to wait

| On the small server | 2 matches | 8 matches |
|---|---|---|
| A tap is answered after | 0.06 s, at worst 0.2 s | 0.06 s, at worst 0.6 s |
| Voice packets that arrive | all 4,824 | all 19,264 |
| A voice on its way through the server | 56 ms | 61 ms, the slowest 5 % 167 ms |

**Fixed:** checking a password was done in JavaScript and stopped every match and voice meanwhile. It is now done beside the game, in less than half the time (`platform/passwords.js`; the same passwords still work).

## 5. Data, and voices over the server

| | Before | Now |
|---|---|---|
| Cricket Cards, 5 phones, one update to everybody | 35 KB | 6.5 KB |
| Raja Rani, one game of 5 rounds | 1.3 MB | 0.3 MB |
| Paper Bingo, one match | 365 KB | 136 KB |
| Ace in Cards, one round | 756 KB | 287 KB |
| A running match is written to the database | 5 times a second at most | every 5 seconds, and always at the end. *Since 29 December after every move, for the same amount of data (`launch-plan.md`, section 2)* |
| One voice over the server to two listeners | 30 KB/s, 142 packets/s | 16 KB/s, 58 packets/s |

Live messages are packed now. A voice sends 25 packets a second instead of 50, nearly nothing while nobody speaks, and no reports about every packet.

3 GB for voices are about 50 hours of one person talking to two others without a pause, all of it over the server. Phones that reach each other directly use none of it. When the 3 GB are used up, only the way over the server ends; the games go on.

This month, until 27 December: 37 MB of the 5 GB.

## 6. More than one server

It can't run on two servers at once: rooms, clocks and connections are in the memory of one. That is all right for this size; a bigger server comes long before a second one.

**Fixed:** two of them did run at once for about a minute whenever a new version went online, and the old one stopped without saving. Matches could jump back or vanish. Now the new server asks the old one to hand over: it saves every match as it is, lets go, and the phones connect to the new one by themselves (`platform/handover.js`). If the new one never comes, the old one goes on after three minutes.

## 7. Sleeping, restarts, and phones that go away

- It stays awake, except from 3 to 6 at night in India (`platform/awake.js`). After a quiet night it answered in 0.4 seconds.
- **Fixed:** the end of the server saves everything first. That took 11 to 27 milliseconds.
- **Fixed:** while the database was waking up, the way for voices was cut off after one second.
- **Fixed:** a database that doesn't answer no longer holds up the tables for ever (15 to 20 seconds at most).
- A phone in the background, without internet or switched off: the table waits 60 seconds, as before.

## 8. Safety, misuse and cost

- Without signing in, only signing in itself, the general information, photos and crash reports answer. A test calls every address to make sure.
- **New limits:** 500 messages at once and 60 a second from one phone, 1,500 requests a minute from one address, 100 KB for a message, 4 voice connections for one player.
- **Fixed:** limits for signing in now go by the visitor's real address. Behind Render's network, strangers could have used up each other's attempts.
- No known hole in any package (`npm audit`, 27 December 2026).
- `docker compose` no longer starts with a secret that is printed in this public repository.

## 9. What is tested

The rules of all five games, with thousands of random matches and an independent referee; nonsense in every live message; and new, in `server/test/server.test.js`: handing over a running match, a proper end, a server that never comes, floods, the voice allowance, a slow database, every address without signing in and with nonsense.

## 10. Where it can run, and how large

| Players at the same time | What to take |
|---|---|
| up to about 50 | the free plan, as now |
| more, or voices for many hours a day | Render *Starter* (0.5 processor, 512 MB). The 5 GB stay the same, so add a card, set `VOICE_GB`, or use a TURN service |
| several hundred | 1 processor and 1 GB on any host with Node 20 or newer and WebSockets |

`Dockerfile` is what Render builds, and any other host with Docker can do the same. `docker-compose.yml` adds a database for a computer of your own; it was corrected, not run: Docker isn't running on this Mac.

**The best next step for voices costs nothing but needs you:** Cloudflare's TURN service. Voices then go over Cloudflare instead of the game server, so they don't touch the 5 GB. [1,000 GB a month are free](https://developers.cloudflare.com/realtime/sfu/pricing). It needs a Cloudflare account of yours and two settings on Render, `CLOUDFLARE_TURN_KEY_ID` and `CLOUDFLARE_TURN_API_TOKEN`. The code for it is there.

## Not checked

- Voices between real phones on real mobile networks, and headphones on a real phone. The test phone is an emulator with Android 16. There a friend's voice came out of the loudspeaker at −24 decibels instead of −39, with and without a direct way.
- iPhones. There is no iPhone app yet.
- How it behaves with more than 50 phones.
