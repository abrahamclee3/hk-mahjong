# Hong Kong Mahjong

A browser game of 4-player Hong Kong mahjong: you play against 3 AI opponents.
Set the minimum faan needed to win, and see every scoring hand on the
**Hands & Points** page.

## If You ONLY want to play
After one online
visit to the website https://abrahamclee3.github.io/lift-track/, 
it works with no network, and can be installed to the home screen / dock
("Install app" in Chrome/Edge, "Add to Home Screen" in Safari).

## Offline / install (PWA)

The single-player game runs entirely in the browser (no server-side logic), and
a service worker (`sw.js`) caches every file on first load. After one online
visit to the website, it works with no network, and can be installed to the home screen / dock
("Install app" in Chrome/Edge, "Add to Home Screen" in Safari).

- Service workers need HTTPS or `localhost`; `npm start` on localhost works.
- **When you change any cached file, bump `CACHE_VERSION` in `sw.js`** and add any
  new files to its `PRECACHE` list. Otherwise returning users may keep seeing
  the old version until the background refresh lands on the next load.
- To test offline: load the page once, then in DevTools > Application >
  Service Workers tick "Offline" (or stop the server) and reload.

No build step and no runtime dependencies. Requires Node.js 18+ for tests and
Python 3 (or any static file server) to run the game.

## Run Your Own Instance

```
npm start            # python3 -m http.server 8000
```

Open http://localhost:8000 for the game and http://localhost:8000/hands.html for the reference.
ES modules do not load from `file://`, so a server is required.

## Layout

```
index.html, hands.html    pages
css/style.css
manifest.webmanifest      PWA manifest
sw.js                     service worker (precache + offline fallback)
js/pwa.js                 service worker registration
icons/                    app icons (icon.svg is the source; PNGs generated with sips)
js/engine.js              all rules, scoring data, payout, player view and AI (no DOM,
                          no Date, no Math.random)
js/app.js                 game page UI (DOM only)
js/tiles.js               tile pictures (inline SVG) and DOM helpers
js/hand-examples.js       tile pictures for each hand on the reference page
js/hands-page.js          reference page UI (DOM only)
```

## Rules implemented

- 144 tiles including 8 flowers; 13 faan limit.
- Points = 2^faan (capped at 13 faan). Discard win: discarder pays all.
  Self-draw: each other player pays all.
- A win is only legal if faan >= the minimum you set (0 to 13, default 3).
- Claims: win > kong / pung > chow (chow only from the player before you).
- Kongs:
  - Exposed kong: claim a discard while holding three of it.
  - Concealed kong: declare four of a kind from your hand, right after drawing.
    Other players see it with the two outer tiles face down.
  - Added kong: add the fourth tile to one of your exposed pungs, right after drawing.
  - Every kong draws a replacement tile from the back of the wall; winning on it
    scores **Kong replacement**. A kong needs at least one tile left in the wall.
  - **Robbing the kong**: an added kong can be robbed by any player who can win
    on that tile (meeting the minimum); a concealed kong only for thirteen orphans.
    The kong player pays as if they had discarded the tile.
  - Kongs count as pungs for scoring; four kongs score **Eighteen arhats**.
- Flowers are replaced automatically. A hand with the wall exhausted is a draw
  and the dealer stays.

## Known limitations

- Single winner per hand (no double ron); when several players can rob a kong,
  the first seat after the kong player wins.
- No extra kong payments (some tables pay per kong); kongs only matter through faan.
- Scoring follows the faan table in `HANDS` inside `js/engine.js`. Review it against
  the table you play with; it is data, so changing it does not change logic.
