# How the pictures were drawn

These scripts draw the pictures in `mobile/assets/`. The app doesn't use this folder; it is only needed to change a drawing. They need [sharp](https://sharp.pixelplumbing.com) (`npm install sharp` in a folder of its own, called `<sharp>` below) and are run from here:

```bash
node ace/faces.mjs <sharp> ace/courts ../assets/ace      # the 52 cards, their back and the emblem
node ace/rooms.mjs <sharp> ../assets/ace                 # the felt and the wallpaper
node bingo/desk.mjs <sharp>                              # the wooden desk
node bingo/make.mjs <sharp> ../assets/bingo              # the crayon and the marker
node cricket/make.mjs <sharp>                            # the ground and the backs of the cards
node raja/cards.mjs <sharp>                              # the cards of Raja Rani
node wwe/back.mjs <sharp>                                # the back of the WWE cards, upright and lying
node names/make.mjs <sharp> --preview <a folder>         # the names of four games as logos
node sound/make.mjs                                      # all sounds and tunes
node avatars/make.mjs <sharp>                            # the 40 characters to choose from, in 3D (5 minutes)
node avatars/make.mjs <sharp> --set robots               # the nine faces of the computers
node avatars/make.mjs <sharp> --set groups               # the two groups on the first page of every game
```

**The names of the games** (`names/`) are logos of 900 × 600 points, all of the same shape. `names/tools.mjs` turns a shape into a field of distances from its edge, and works out bevels, outlines, thickness, metal, gems and light from that. `names/make.mjs` has one function for each logo; for a new game, add one, and its picture to `src/platform/GameLogo.js`. `names/letters.json` holds the outlines of the letters, taken from Cinzel, Barlow Condensed, Fredoka and Kalam, which are free to use (SIL Open Font Licence). With `--preview` it also saves each one on the background of its game.

**The characters** (`avatars/`) are modelled in `make.mjs` out of soft shapes: a head, strands of hair, clothes, glasses. `PEOPLE` at the end lists them, one line each. `studio.metal` is the studio, a small path tracer with four lamps, and `render.swift` runs it on the Mac's graphics chip; nothing has to be installed. `--quick --only child-f1,adult-m3 --sheet out.jpg` shows a few in a second. For a new one, add its id to `server/src/social/avatars.js` and `src/platform/social/avatars.js` too. The robots are in `ROBOTS`, one for each colour in `src/platform/computer/AIPlayerFactory.js`; `GROUPS` says who stands where in *Play with friends* and *Play with computer*. Both are saved in `assets/play/`.

The logo is drawn by a script of its own that needs nothing installed. From `mobile/`:

```bash
node art/logo/make.mjs
```

It writes the app's icon, Android's icon parts, the start picture, the browser's icon, everything in `assets/logo/` and `src/platform/logo.js` (where each part of the logo sits, for the opening in `src/platform/Splash.js`). The parts themselves are in `logo/parts.mjs`: one grid of 128 × 128 pixels, one function for each part. `logo/previous/` keeps the striped R that was used before.

The colours of the cards are at the top of `ace/suits.mjs`. `ace/courts/` holds the twelve court cards by Dmitry Fomin as they are on Wikimedia Commons (CC0). `ace/glyphs.json` holds the outlines of the letters on the cards, taken from the fonts by `ace/glyphs.py`.
