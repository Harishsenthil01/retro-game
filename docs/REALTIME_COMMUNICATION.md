# Live connection

Socket.IO carries everything that has to arrive at once: rooms, moves, who is online, messages. **No voice goes through it.**

## Connecting

1. The app connects with its access token. A wrong or ended one is refused with `unauthorized`; if the server is just starting, with `busy`, and the app tries again.
2. The server checks the session in the database, once for each connection.
3. When a session ends (signed out elsewhere, new password), its connections are closed at once.
4. The token is good for 15 minutes, the connection for as long as it lives. A reconnect takes a fresh token.

Packets are compressed. More than a normal phone sends is refused (`platform/limits.js`).

## A move

```
phone  → ace:play { card: "7H", turn: 12 }
server → { ok: true }                         only to this phone
server → ace:state { … }                      to everybody in the room, each their own view
```

| Danger | What protects |
|---|---|
| The same move twice (double tap, bad line) | Every turn has a **number**. A move for an old number is refused: "That turn is already over." |
| A move that isn't allowed | The rules on the server refuse it and change nothing |
| Two moves at the same time | One queue for each game: one after the other |
| Messages in the wrong order, or lost | Every `state` is the **whole** view, not a change. The newest one is always enough |
| Seeing somebody else's cards | They aren't in the view that is sent |

## When something breaks

| What | Then |
|---|---|
| A phone loses the line or goes to the background | The others see it, and the match waits 60 seconds (`RECONNECT_SECONDS`). Nobody plays for them. Back again, the phone gets the newest state |
| They don't come back | They are taken out; the others play on |
| Two turns in a row without a move | They are asked whether they are still there |
| The host is gone | Somebody stands in after 45 seconds and hands back later |
| The server is killed | Every move is saved within a quarter of a second. The new server loads all rooms and goes on (`test/crash.test.js`) |
| A new version starts | It asks the old one to save and let go (`platform/handover.js`) |
| A match has ended | Its result is written down once, however often it is tried (`room.owed`, key of `match_results`) |

A room is closed when its last player leaves, or after 6 hours in which nobody was connected.

## Who is online

`social/presence.js` counts the connections of a person. Online: at least one phone is connected and the app is in front. Socket.IO's heartbeat finds connections that are dead without having said so. Two phones count as one person. Everybody can hide being online and when they were last there; then the server doesn't send it at all.

## A second server

Today one server holds all rooms in its memory. That is enough for a few hundred people and faster than anything else. For more servers at once:

1. **Redis** for messages between them (Socket.IO's Redis adapter) and for who is online.
2. **Every room has one home.** All its players are led to the server that holds it, or the room moves into Redis with a lock.
3. Limits (`platform/limits.js`) and waiting invitations move to Redis as well.
4. `rooms.js`, `presence.js`, `limits.js` and `handover.js` are the only places that have to change.

Not built, because one server isn't nearly full: 130 MB of 512 with 50 phones ([server-report.md](server-report.md)).
