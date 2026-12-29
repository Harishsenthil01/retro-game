# The games

## One contract

Every game has a file `play.js` with the same functions. The platform plays all games through nothing but these, and knows no rule of any of them. The full text is in `server/src/platform/contract.js`.

| Function | What for |
|---|---|
| `id`, `players` | Name, and how few and how many can play. No two games need be alike |
| `start(how)` | A new match, dealt and ready |
| `turn(state)` | Who has to move, or nobody |
| `moves(state, player)`, `move(state, player, move)` | What is allowed; check it and carry it out, or refuse it and change nothing |
| `step(state)`, `timeUp(state)` | Going on where nobody has to do anything; the time is over |
| `leave`, `stop` | Somebody is out for good; the host ends it |
| `over`, `early`, `winners`, `results` | How it ended |
| `view(state, player)` | **What this player may see.** Put together from nothing, so nothing hidden can slip through |

The state of a match is plain data, so it can be written down and read again at any moment. A game that lacks a function can't be registered: the server doesn't start. `server/test/contract.test.js` plays whole matches of every game through the contract alone.

```
registry (games/index.js)
   └─ rooms.js of the game  ──extends──▶  platform/rooms.js   codes, lobby, clocks, saving, absence
        └─ engine.js        the rules, without clocks, database or network
             └─ play.js     the same rules as the contract wants them
   result ──▶ platform/gameStore.js ──▶ numbers, rating, place ──▶ friends, achievements
```

## A rating for every game

`platform/rating.js`: Elo for any number of players, starting at 1,200. After a match everybody is compared with everybody else at the table; the first ten matches move the number faster. It is saved under *player and game*, so what happens in Bingo never touches Ace.

| Counts | Doesn't count |
|---|---|
| Online matches between people that were played to the end | Games on one phone, against computers |
| Whoever walks away: last place | A match the host stopped |
| Everybody level at the top: a draw | More than 10 matches a day between the same two people |

## Without internet

Games on one phone and against computers run on the phone, with copies of the same rules (`npm run copy-rules`). Their results stay on the phone and never reach the ratings: a phone could claim anything.

## Computers

Each game has an adapter in `mobile/src/games/<id>/computer/` that says which moves there are and picks one. It gets exactly the view a person in that seat would get. Its move goes through the same rules as everybody's.

| Level | Raja Rani | WWE, Cricket | Bingo | Ace |
|---|---|---|---|---|
| **Easy** | remembers who turned out to be wrong | any figure | any number | any allowed card, but doesn't walk into a cut it knows of |
| **Medium** | also knows which card it has given away, and to whom | what looks strong on its card | fills the line that is nearly full | rules of thumb, and estimates whether everybody can still follow |
| **Hard** | remembers where every card went | knows how good a figure is among all cards, and which cards come back | looks for the lines that win with the fewest numbers | thinks through what every card could lead to |

### Planned: 15 levels

Three levels are easy to choose from, and that stays what a player sees. Behind them there will be fifteen, so that a computer can be matched to a rating:

| Level | Looks ahead | Memory | Mistakes | Shown as |
|---|---|---|---|---|
| 1–3 | nothing | none | 60 %, 45 %, 30 % | Easy |
| 4–6 | rules of thumb | the last turn | 25 %, 18 %, 12 % | Easy to medium |
| 7–9 | rules of thumb | half of the match | 9 %, 6 %, 3 % | Medium |
| 10–12 | a few possible deals | nearly everything | 6 %, 4 %, 2 % | Medium to hard |
| 13–15 | many possible deals | everything | 2 %, 1 %, 0 % | Hard |

A *mistake* means the second-best sensible move, never one that isn't allowed and never one that only a computer could make. Which level fits which rating has to be **measured** by playing them against each other thousands of times, game by game, as was done for Ace on 29 December ([ace-in-cards-report.md](testing/ace-in-cards-report.md)). Before that, a table like this one is only a plan.

**Computers at online tables** aren't there yet either. They will run on the server, as players of their own kind who are named as computers, whose moves go through `move()` like everybody's, and with whom a match changes no rating.

## Adding a game

[README.md](../README.md#adding-a-game) has the short list, `.claude/skills/retro-game/` the whole recipe.
