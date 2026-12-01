/**
 * Tile graphics. Every tile is drawn as inline SVG (no image files), so it scales
 * cleanly and is cached offline with the rest of the app.
 *
 * tileSvg / tileLabel / parseGroups are pure (no DOM) and unit tested.
 * tileEl / tilesEl / groupsEl build DOM and only run in the browser.
 *
 * Tile ids: c1..c9 characters, d1..d9 dots, b1..b9 bamboo, we ws ww wn winds,
 * dr dg dw dragons, f1..f8 flowers, and 'back' for a face-down tile.
 */

const SUIT_NAMES = { c: 'Character', d: 'Dot', b: 'Bamboo' };
const WIND_NAMES = { we: 'East', ws: 'South', ww: 'West', wn: 'North' };
const DRAGON_NAMES = { dr: 'Red dragon', dg: 'Green dragon', dw: 'White dragon' };
const FLOWER_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter', 'Plum', 'Orchid', 'Chrysanthemum', 'Bamboo'];

/** Human-readable tile label, e.g. "1 Dot", "East", "Red dragon", "Plum flower". */
export function tileLabel(tile) {
  if (tile === 'back') return 'Hidden tile';
  if (tile[0] === 'f') return `${FLOWER_NAMES[Number(tile[1]) - 1]} flower`;
  if (WIND_NAMES[tile]) return `${WIND_NAMES[tile]} wind`;
  if (DRAGON_NAMES[tile]) return DRAGON_NAMES[tile];
  return `${tile[1]} ${SUIT_NAMES[tile[0]]}`;
}

/** "c1 c2 c3 | d5 d5" -> [['c1','c2','c3'], ['d5','d5']] */
export function parseGroups(text) {
  return text.split('|').map((g) => g.trim().split(/\s+/).filter(Boolean)).filter((g) => g.length);
}

// ------------------------------------------------------------
// SVG faces (viewBox 0 0 60 80)
// ------------------------------------------------------------

const RED = '#c0392b';
const GREEN = '#1a7a3c';
const BLUE = '#1f4e9c';
const INK = '#222222';

const text = (s, x, y, size, fill, weight = 700) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle">${s}</text>`;

// Characters
const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const characterFace = (rank) => text(NUMERALS[rank - 1], 30, 36, 30, INK) + text('萬', 30, 68, 28, RED);

// Dots: [x, y, color]
const DOT_LAYOUT = {
  2: [[30, 22, GREEN], [30, 58, RED]],
  3: [[17, 16, BLUE], [30, 40, RED], [43, 64, GREEN]],
  4: [[20, 24, BLUE], [40, 24, GREEN], [20, 56, GREEN], [40, 56, BLUE]],
  5: [[20, 22, BLUE], [40, 22, GREEN], [30, 40, RED], [20, 58, GREEN], [40, 58, BLUE]],
  6: [[20, 18, GREEN], [40, 18, GREEN], [20, 42, RED], [40, 42, RED], [20, 64, RED], [40, 64, RED]],
  7: [[17, 15, GREEN], [30, 22, GREEN], [43, 29, GREEN],
    [20, 48, RED], [40, 48, RED], [20, 66, RED], [40, 66, RED]],
  8: [[20, 14, BLUE], [40, 14, BLUE], [20, 31, BLUE], [40, 31, BLUE],
    [20, 48, BLUE], [40, 48, BLUE], [20, 65, BLUE], [40, 65, BLUE]],
  9: [[15, 18, GREEN], [30, 18, GREEN], [45, 18, GREEN],
    [15, 40, RED], [30, 40, RED], [45, 40, RED],
    [15, 62, BLUE], [30, 62, BLUE], [45, 62, BLUE]],
};

function dotFace(rank) {
  if (rank === 1) {
    return `<circle cx="30" cy="40" r="19" fill="${GREEN}"/>`
      + '<circle cx="30" cy="40" r="14" fill="none" stroke="#fff" stroke-width="2"/>'
      + `<circle cx="30" cy="40" r="8" fill="${RED}"/>`
      + '<circle cx="30" cy="40" r="3" fill="#fff"/>';
  }
  const r = rank <= 5 ? 8 : 6.5;
  return DOT_LAYOUT[rank].map(([x, y, c]) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
    + `<circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="none" stroke="#fff" stroke-width="1.4"/>`).join('');
}

// Bamboo: [x, y, color] stick centers
const STICK_LAYOUT = {
  2: [[30, 20, GREEN], [30, 60, GREEN]],
  3: [[30, 20, GREEN], [20, 58, GREEN], [40, 58, GREEN]],
  4: [[20, 22, GREEN], [40, 22, GREEN], [20, 58, GREEN], [40, 58, GREEN]],
  5: [[20, 22, GREEN], [40, 22, GREEN], [30, 40, RED], [20, 58, GREEN], [40, 58, GREEN]],
  6: [[15, 22, GREEN], [30, 22, GREEN], [45, 22, GREEN], [15, 58, GREEN], [30, 58, GREEN], [45, 58, GREEN]],
  7: [[30, 14, RED], [15, 42, GREEN], [30, 42, GREEN], [45, 42, GREEN],
    [15, 66, GREEN], [30, 66, GREEN], [45, 66, GREEN]],
  8: [[13, 22, GREEN], [24, 22, GREEN], [36, 22, GREEN], [47, 22, GREEN],
    [13, 58, GREEN], [24, 58, GREEN], [36, 58, GREEN], [47, 58, GREEN]],
  9: [[15, 14, GREEN], [30, 14, RED], [45, 14, GREEN],
    [15, 40, GREEN], [30, 40, RED], [45, 40, GREEN],
    [15, 66, GREEN], [30, 66, RED], [45, 66, GREEN]],
};

const stick = (x, y, color) =>
  `<rect x="${x - 3.5}" y="${y - 10}" width="7" height="20" rx="3" fill="${color}"/>`
  + `<line x1="${x - 3.5}" y1="${y}" x2="${x + 3.5}" y2="${y}" stroke="#fff" stroke-width="1.3"/>`;

function bambooFace(rank) {
  if (rank === 1) {
    return `<ellipse cx="30" cy="47" rx="13" ry="15" fill="${GREEN}"/>`
      + `<circle cx="30" cy="25" r="9" fill="${GREEN}"/>`
      + `<polygon points="37,23 46,27 37,30" fill="${RED}"/>`
      + '<circle cx="33" cy="23" r="2.2" fill="#fff"/>'
      + `<path d="M22 58 Q14 70 18 74 Q26 68 30 62 Z" fill="${RED}"/>`
      + `<ellipse cx="28" cy="47" rx="7" ry="9" fill="none" stroke="#fff" stroke-width="1.5"/>`
      + `<path d="M26 62 L24 70 M33 62 L35 70" stroke="${RED}" stroke-width="2" stroke-linecap="round"/>`;
  }
  return STICK_LAYOUT[rank].map(([x, y, c]) => stick(x, y, c)).join('');
}

const WIND_CHARS = { we: ['東', 'E'], ws: ['南', 'S'], ww: ['西', 'W'], wn: ['北', 'N'] };
const windFace = (tile) => text(WIND_CHARS[tile][0], 30, 55, 42, INK)
  + text(WIND_CHARS[tile][1], 10, 15, 11, '#777', 600);

function dragonFace(tile) {
  if (tile === 'dr') return text('中', 30, 56, 46, RED);
  if (tile === 'dg') return text('發', 30, 56, 44, GREEN);
  return `<rect x="14" y="16" width="32" height="48" rx="3" fill="none" stroke="${BLUE}" stroke-width="3.5"/>`
    + `<rect x="19" y="21" width="22" height="38" rx="2" fill="none" stroke="${BLUE}" stroke-width="1.5"/>`;
}

const FLOWER_CHARS = ['春', '夏', '秋', '冬', '梅', '蘭', '菊', '竹'];
function flowerFace(tile) {
  const n = Number(tile[1]);
  const color = n <= 4 ? RED : GREEN;
  // The small number is the seat the flower belongs to (1 = East dealer ... 4).
  const seat = ((n - 1) % 4) + 1;
  return text(FLOWER_CHARS[n - 1], 30, 48, 36, color)
    + `<circle cx="30" cy="66" r="7" fill="none" stroke="${color}" stroke-width="1.5"/>`
    + text(String(seat), 30, 70, 10, color);
}

function backFace() {
  return '<rect x="5" y="5" width="50" height="70" rx="5" fill="#2f8f6b"/>'
    + '<rect x="11" y="11" width="38" height="58" rx="3" fill="none" stroke="#bfe8d4" stroke-width="2"/>'
    + '<path d="M11 11 L49 69 M49 11 L11 69" stroke="#bfe8d4" stroke-width="1.2" opacity="0.6"/>';
}

function faceFor(tile) {
  if (tile === 'back') return backFace();
  if (tile[0] === 'f') return flowerFace(tile);
  if (WIND_CHARS[tile]) return windFace(tile);
  if (tile === 'dr' || tile === 'dg' || tile === 'dw') return dragonFace(tile);
  const rank = Number(tile[1]);
  if (tile[0] === 'c') return characterFace(rank);
  if (tile[0] === 'd') return dotFace(rank);
  if (tile[0] === 'b') return bambooFace(rank);
  throw new Error(`Unknown tile ${tile}`);
}

const FONT = "'PingFang TC','PingFang HK','Hiragino Sans CNS','Noto Sans CJK TC','Microsoft JhengHei',sans-serif";
const svgCache = new Map();

/** SVG markup for one tile (or 'back'). Pure and cached. */
export function tileSvg(tile) {
  let svg = svgCache.get(tile);
  if (!svg) {
    const fill = tile === 'back' ? '#1d6b4a' : '#fbf8ee';
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80" font-family="${FONT}" aria-hidden="true" focusable="false">`
      + `<rect x="1" y="1" width="58" height="78" rx="7" fill="${fill}" stroke="#6f6f60" stroke-width="1.5"/>`
      + `${faceFor(tile)}</svg>`;
    svgCache.set(tile, svg);
  }
  return svg;
}

// ------------------------------------------------------------
// DOM helpers (browser only)
// ------------------------------------------------------------

/** A tile element. size: 'xs' | 'sm' | 'md' | 'lg'. */
export function tileEl(tile, { size = 'md', className = '' } = {}) {
  const node = document.createElement('span');
  node.className = `mj-tile mj-${size}${className ? ` ${className}` : ''}`;
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', tileLabel(tile));
  node.title = tileLabel(tile);
  node.innerHTML = tileSvg(tile);
  return node;
}

/** A row of tiles. */
export function tilesEl(tiles, opts = {}) {
  const row = document.createElement('span');
  row.className = 'mj-row';
  for (const t of tiles) row.append(tileEl(t, opts));
  return row;
}

/** Several tile groups (sets) side by side with a gap between sets. */
export function groupsEl(groups, opts = {}) {
  const box = document.createElement('span');
  box.className = 'mj-groups';
  for (const g of groups) box.append(tilesEl(g, opts));
  return box;
}
