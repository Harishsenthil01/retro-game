# The drawn players of Cricket Cards

Decided by the user on 29 December 2026: the real photos and the real names of all cricketers go. Every player becomes an
invented person with a premium, hand-inked doodle illustration. **Only the players change.** The theme, the card design, the
teams, the formats and the rules stay ("I'm not asking entire theme need to be changed … Only the players"). Once no photo
is left, the photo credits go too.

**State:** three samples are made and wait for the user's approval (`cricket-players-samples.jpg`). No player of the game has
been changed yet.

## The style

- Inked outlines of varying weight with a bold outer line, loose pen lines, cross-hatching and stippling in the shadows,
  gouache and marker colours, a warm light from the upper right. A realistic adult athlete with a strong expression. No flat
  vector art, no photo look, no 3D, no child-like figures.
- One drawing for each player, never one figure with another hairstyle. Every description fixes: age, build, shape of the
  face, nose, jaw, eyes, skin, hair, beard, one special mark, and the action.
- **Wide pictures.** The window on the large card is about 2.1 times wider than high. The face and what the hands do have to
  lie in the upper half, next to each other. A bowler with the arm straight up loses the face or the ball: take the run-up,
  the gather, the follow-through or a shout instead.
- **Cricket has to be right.** A bent arm at the release is a throw. Gloves, pads and grip as in the real game.
- Drawn on pure green (#00FF00) without a shadow, no green on the figure. `mobile/art/cricket/players.mjs` cuts it out.

## What must not be in a picture

- The likeness of a real cricketer or any other real person. No photo is ever given to the drawing model, and no real name.
- A real kit. Two drafts were thrown away for that: black with silver ferns is New Zealand's, maroon with a palm tree and a
  sun is the crest of the West Indies. Shirts have invented colours and patterns, also for countries.
- Letters, numbers, logos, makers' and sponsors' marks, flags.

## In the app

`mobile/src/games/cricket/Drawn.js` has every drawing with its size and `look`, the part that has to be in view at any shape of
card. Behind it are the colours of the team or the country and a layer of pen doodles, so one drawing fits the cards of both
formats. `Photo` in `Card.js` takes a drawing before a photo. A drawing has about 85 KB, all 127 about 11 MB (the photos: 4 MB).

## Register of the pictures

All were made on 29 December 2026 from written descriptions, with the model `gpt-image-2.5-sunburst` through Figma AI, in the
file "Retro Game – Cricket artwork" of the connected Figma account. No other picture was used as a source.

| Picture | Person | Name looked up |
|---|---|---|
| `rudran-velar.webp` | Rudran Velar, India, batsman | 29 December 2026, web search: no cricketer found |
| `tavion-bexley.webp` | Tavion Bexley, West Indies, bowler | the same |
| `ewan-marrick.webp` | Ewan Marrick, New Zealand, wicketkeeper | the same |
| `doodles.webp` | – | – |

A web search isn't a legal check. **Needs a lawyer's word before a public launch:** who owns pictures made with a drawing model
(in some countries nobody does, so others might copy them), and the names of the teams and of the IPL, which stay in the game.

## What has to change for all 127 players

| What | Where |
|---|---|
| Names, and `photo` with a new short name | `server/src/games/cricket/players.js`, then `npm run copy-rules` |
| Names in databases that exist: `fill()` updates country, role and photo, not the name | `server/src/games/cricket/store.js` |
| Drawings instead of `PHOTOS` and `CREDITS`; the 127 photos are deleted | `mobile/src/games/cricket/Drawn.js`, `photos.js`, `skin.js`, `assets/cricketers/` |
| Players on the first page and in "How to play" | `mobile/src/games/cricket/samples.js` |
| The © button and its page, the sentence about the photos in the rules (`cricket.info.photos`, a test compares it) | `app/(app)/cricket/credits.js`, `players.js`, `games/wwe/Information.js`, the dictionary, `guidelines.md` |
| Tests and guides with real names | `server/test/cricket*.test.js`, `card-rounds*.test.js`, README, the skill |

- A player keeps the number (`no`) and the row in the database, so card sets and saved matches stay whole.
- Apps up to 2.5.0 don't have the drawings. With the new server they show the new names with the plain figure in a cap.
- **The figures.** They are the real ones: 18,426 runs in 463 matches is one person only, whatever the card calls him. As long
  as they stay, a fan knows who is meant, and Cricsheet's licence asks for its name to be mentioned. Slightly different
  figures of the same strength would solve both, and hardly change how the cards play. The user hasn't decided this.
- The flags come from flag-icons (MIT License), which wants its notice kept somewhere in the app.
