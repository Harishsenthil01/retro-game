# Database

PostgreSQL. Online at Neon, on your own computer a small one inside the server (PGlite) that needs no set-up. Both run the same SQL.

## Tables

| Table | One row is | Important |
|---|---|---|
| `users` | an account | Name unique in any spelling. Password only as a hash. `session` goes up with a new password. `suspended_at` closes an account. `google_sub` and `apple_sub`: the person's number there, once each |
| `sessions` | a signed-in phone | Only the **hash** of the refresh token, how often it was renewed, name of the phone, when and why it ended |
| `friendships` | two people | The smaller id first, so a pair is there once. Asked or accepted |
| `friend_marks`, `played_with` | a favourite; who played with whom, how often | |
| `blocks`, `reports` | who has blocked whom; a report with its reason and words | |
| `invites` | an invitation into a room | Ends after two hours, or with the room. Deleted after 30 days |
| `notices` | a piece of news for one person | Deleted after 60 days |
| `devices` | the address of a phone for notifications | |
| `conversations`, `conversation_members`, `messages` | two people; how far each has read; a message | **Messages for 24 hours.** `(from_id, client_id)` unique: one that is sent twice is there once |
| `rooms` (Raja Rani), `game_rooms` (all others) | an open room with its running match | The whole match as JSON, written after every move |
| `match_results` | how a match ended for one player | Place, rating before and after. 90 days. `(match_id, user_id)` is the key, so a match counts once |
| `player_totals` | one player in one game | Played, wins, draws, **rating**, streaks. `(user_id, game)` is the key: every game on its own |
| `achievements` | a medal somebody has | |
| `wwe_sets`, `wwe_cards`, `wwe_photos` | card sets, cards, photos of own cards | The 150 cards of the game can't be changed |
| `cricket_players`, `cricket_records`, `cricket_photos`, `cricket_sets`, `cricket_own` | cricketers, figures for each format, photos, own sets, own players | Figures an admin has changed stay |
| `crash_reports` | a problem in the app | Without a name |
| `app_meta` | a value the server keeps for itself | |
| `matches`, `match_players`, `match_rounds`, `games`, `game_players`, `round_results` | matches up to version 2.1 | Only read once, to add them up. Nothing new is written |

## How they hang together

```
users ─┬─< sessions
       ├─< friendships, blocks, reports, invites, notices, devices
       ├─< conversation_members >── conversations ──< messages
       ├─< player_totals        one row for each game
       └─< match_results        one row for each match and player
game_rooms / rooms              host_id → users; the players are inside the match
```

Everything about a person hangs on `users`. Deleting an account takes it all out; only the empty row stays, so that old matches of other people don't break.

## Changing a table

There is no migration tool. Every part creates its tables with statements that may run any number of times (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE … ADD COLUMN IF NOT EXISTS`), and the server runs them when it starts. Rules:

1. **Only add.** A column that isn't used any more stays.
2. **What has to happen once** gets a marker in `app_meta` (`takeOver` in `platform/gameStore.js` is an example).
3. Old servers must be able to live with the new column: during an update both run for a moment.
4. Before publishing, try it on a copy of old data: `server/test/totals.test.js` does that.

The database on the phone has numbered steps instead: add a new one at the end of `MIGRATIONS` in `mobile/src/db/`, never change an old one.

## What isn't kept

- **The course of a match.** Only how it ended, for 90 days. The user had the histories removed.
- **Who is online** and running invitations: in memory, because they are worthless after a restart.
- **Pictures of the game itself:** they are in the app. Uploaded ones are in PostgreSQL, at most 400 KB each ([launch-plan.md](launch-plan.md#4-pictures) says when that should change).

## Being gentle with the database

Neon's free plan has 100 hours a month and wakes for five minutes with every question. So an empty server asks as good as nothing: old things are cleared twice a day, and messages only when one is due. Every connection comes from one pool (`PG_POOL_MAX`, 10).
