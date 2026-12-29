# Finding a match

**Today:** people play with friends. A room is made with one tap, friends come by invitation, link or code, and the host starts. **Finding strangers isn't built yet.** This page says what is there and how the rest is planned, so that it can be built in one go.

## There today

| | How |
|---|---|
| **Room code** | 6 characters without look-alikes, checked against all games. Good as long as the room is open |
| **Invitation** | One tap on a friend. A banner on their phone, *Join*, or not now. It can be taken back, and ends after two hours or with the room |
| **Link** | Opens the room without a code, for 24 hours. Sealed with the server's key, so it can't be made up |
| **Lobby** | Who is there, who is ready, who is invited. The host sets the rules, removes players, starts |
| **Starting too early** | If invited friends haven't answered yet, the host is asked first |
| **Host gone** | Somebody stands in after 45 seconds and hands back later |

One player can only be in one room of each game: whoever enters another one leaves the first.

## Planned: filling up a room

What you asked for, step by step. All times are settings, not numbers in the code.

```
host starts looking ──▶ WAIT for friends ──▶ ask STRANGERS ──▶ fill with COMPUTERS ──▶ start
                        MATCH_WAIT_FRIENDS     MATCH_WAIT_PLAYERS      only if the host wants it
                        90 s, starts again      30 s
                        with every answer
```

1. **Friends first.** As long as an invitation is open and the time isn't over, nobody else is asked and no computer comes.
2. **Then people who are looking** for this game, those with the closest rating first.
3. **Then computers**, if the host has allowed it. They are named as computers, everywhere.
4. As soon as the table is full, or the host taps *Start*, it is over.

## Planned: playing with strangers

- **Looking** is a message, `match:find { game }`, and `match:stop`. Whoever is looking twice is there once: the key is the account and the game.
- **The closest rating wins.** It starts with ±100 around one's own number in *this* game and widens by 50 every 5 seconds, without end after a minute.
- **Two at the same moment** can't get the same seat: looking goes through one queue, like every other change to a room.
- **Not together:** people who have blocked each other.
- **Losing the line** ends looking after 10 seconds.
- Nobody writes or talks to a stranger before both agree: only the ready-made sentences. Children play as well.

**Where it goes:** `server/src/matchmaking/` as a part of its own that knows only `platform` and gets the rooms of all games from `app.js`. The list of who is looking stays in memory; with a second server it moves to Redis.

**Tests it needs:** two at the same moment, looking twice, stopping while a match is found, losing the line, a friend who comes in the last second, and that no computer comes too early.

**When it makes sense:** as soon as enough people are online at the same time. With ten players a day everybody would only wait.
