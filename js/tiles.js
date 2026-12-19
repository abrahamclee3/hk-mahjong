/**
 * Tile graphics. Every tile is drawn as inline SVG (no external image files),
 * styled after traditional Hong Kong ivory-and-jade mahjong tiles so it scales
 * cleanly and stays cached offline with the rest of the app.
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
// SVG faces (face area 0..60 x 0..80 inside 66x88 3D tile shell)
// ------------------------------------------------------------

const RED = '#b8291e';
const GREEN = '#1b6e3c';
const BLUE = '#1d498c';
const INK = '#1e1b18';
const GOLD = '#b8862d';
const IVORY = '#faf4e6';

const SERIF = "'Songti TC','Noto Serif TC','PMingLiU','STSong','PingFang TC',serif";
const SANS = "'PingFang TC','PingFang HK','Hiragino Sans CNS','Noto Sans CJK TC',sans-serif";

const text = (s, x, y, size, fill, weight = 700, family = SERIF) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" font-family="${family}" fill="${fill}" text-anchor="middle">${s}</text>`;

// Characters (萬子)
const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const characterFace = (rank) =>
  text(NUMERALS[rank - 1], 30, 35, 29, INK, 700)
  + text('萬', 30, 68, 28, RED, 700);

// Dots (筒子): [x, y, color]
const DOT_LAYOUT = {
  2: [[30, 22, GREEN], [30, 58, BLUE]],
  3: [[17, 17, BLUE], [30, 40, RED], [43, 63, GREEN]],
  4: [[20, 24, BLUE], [40, 24, GREEN], [20, 56, GREEN], [40, 56, BLUE]],
  5: [[19, 21, BLUE], [41, 21, GREEN], [30, 40, RED], [19, 59, GREEN], [41, 59, BLUE]],
  6: [[20, 18, GREEN], [40, 18, GREEN], [20, 43, RED], [40, 43, RED], [20, 64, RED], [40, 64, RED]],
  7: [[16, 15, GREEN], [30, 21, GREEN], [44, 27, GREEN],
    [20, 48, RED], [40, 48, RED], [20, 65, RED], [40, 65, RED]],
  8: [[20, 14, BLUE], [40, 14, BLUE], [20, 31, BLUE], [40, 31, BLUE],
    [20, 48, BLUE], [40, 48, BLUE], [20, 65, BLUE], [40, 65, BLUE]],
  9: [[15, 18, GREEN], [30, 18, GREEN], [45, 18, GREEN],
    [15, 40, RED], [30, 40, RED], [45, 40, RED],
    [15, 62, BLUE], [30, 62, BLUE], [45, 62, BLUE]],
};

function dotPip(x, y, r, color) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
    + `<circle cx="${x}" cy="${y}" r="${(r * 0.66).toFixed(2)}" fill="none" stroke="${IVORY}" stroke-width="${r > 7 ? 1.4 : 1.15}"/>`
    + `<circle cx="${x}" cy="${y}" r="${(r * 0.3).toFixed(2)}" fill="${IVORY}"/>`
    + `<circle cx="${x}" cy="${y}" r="${(r * 0.14).toFixed(2)}" fill="${color}"/>`;
}

function dotFace(rank) {
  if (rank === 1) {
    // Classic flower-wheel medallion for 1-Dot
    const petals = [];
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      const px = (30 + Math.cos(a) * 14.5).toFixed(1);
      const py = (40 + Math.sin(a) * 14.5).toFixed(1);
      petals.push(`<circle cx="${px}" cy="${py}" r="2.2" fill="${IVORY}"/>`);
    }
    return `<circle cx="30" cy="40" r="20" fill="${GREEN}"/>`
      + `<circle cx="30" cy="40" r="17.8" fill="none" stroke="${IVORY}" stroke-width="1.2" stroke-dasharray="2.4 2"/>`
      + petals.join('')
      + `<circle cx="30" cy="40" r="11.2" fill="${IVORY}"/>`
      + `<circle cx="30" cy="40" r="9.4" fill="${RED}"/>`
      + `<circle cx="30" cy="40" r="5.5" fill="none" stroke="${IVORY}" stroke-width="1.3"/>`
      + `<circle cx="30" cy="40" r="2.3" fill="${IVORY}"/>`;
  }
  const r = rank <= 5 ? 8.2 : 6.6;
  return DOT_LAYOUT[rank].map(([x, y, c]) => dotPip(x, y, r, c)).join('');
}

// Bamboo (索子): [x, y, color] stick centers
const STICK_LAYOUT = {
  2: [[30, 21, BLUE], [30, 59, GREEN]],
  3: [[30, 20, BLUE], [20, 58, GREEN], [40, 58, GREEN]],
  4: [[20, 22, BLUE], [40, 22, GREEN], [20, 58, GREEN], [40, 58, BLUE]],
  5: [[19, 22, GREEN], [41, 22, BLUE], [30, 40, RED], [19, 58, BLUE], [41, 58, GREEN]],
  6: [[15, 22, GREEN], [30, 22, GREEN], [45, 22, GREEN], [15, 58, BLUE], [30, 58, BLUE], [45, 58, BLUE]],
  7: [[30, 14, RED], [15, 42, GREEN], [30, 42, BLUE], [45, 42, GREEN],
    [15, 65, GREEN], [30, 65, BLUE], [45, 65, GREEN]],
  8: [[13, 22, GREEN], [24, 22, GREEN], [36, 22, GREEN], [47, 22, GREEN],
    [13, 58, BLUE], [24, 58, BLUE], [36, 58, BLUE], [47, 58, BLUE]],
  9: [[15, 14, GREEN], [30, 14, RED], [45, 14, BLUE],
    [15, 40, GREEN], [30, 40, RED], [45, 40, BLUE],
    [15, 66, GREEN], [30, 66, RED], [45, 66, BLUE]],
};

/** Sculpted jointed bamboo stalk centered at (x, y). */
function stick(x, y, color, compact = false) {
  const h = compact ? 17 : 20;
  const half = h / 2;
  const w = compact ? 6.4 : 7.2;
  const hw = w / 2;
  return `<path d="M${x - hw} ${y - half + 2} Q${x} ${y - half - 1} ${x + hw} ${y - half + 2} `
    + `L${x + hw - 1.1} ${y - 1.2} L${x + hw} ${y} L${x + hw - 1.1} ${y + 1.2} `
    + `L${x + hw} ${y + half - 2} Q${x} ${y + half + 1} ${x - hw} ${y + half - 2} `
    + `L${x - hw + 1.1} ${y + 1.2} L${x - hw} ${y} L${x - hw + 1.1} ${y - 1.2} Z" fill="${color}"/>`
    + `<line x1="${x - hw + 0.6}" y1="${y}" x2="${x + hw - 0.6}" y2="${y}" stroke="${IVORY}" stroke-width="1.3"/>`
    + `<line x1="${x}" y1="${y - half + 3.2}" x2="${x}" y2="${y - 2.3}" stroke="${IVORY}" stroke-width="1.1" stroke-linecap="round" opacity="0.85"/>`
    + `<line x1="${x}" y1="${y + 2.3}" x2="${x}" y2="${y + half - 3.2}" stroke="${IVORY}" stroke-width="1.1" stroke-linecap="round" opacity="0.85"/>`;
}

function bambooFace(rank) {
  if (rank === 1) {
    // Traditional 1-Bamboo sparrow/peacock bird
    return `<path d="M21 56 C13 64 11 72 15 74 C20 74 26 67 29 61 Z" fill="${BLUE}"/>`
      + `<path d="M25 57 C19 66 20 74 25 74 C29 73 32 66 33 60 Z" fill="${GREEN}"/>`
      + `<path d="M31 57 C30 66 34 73 39 73 C42 72 40 64 36 56 Z" fill="${RED}"/>`
      + `<ellipse cx="30" cy="45" rx="12" ry="14" fill="${GREEN}"/>`
      + `<path d="M20 44 C20 35 31 35 36 43 C32 52 22 52 20 44 Z" fill="${RED}"/>`
      + `<path d="M22 44 C25 40 31 40 34 44" fill="none" stroke="${IVORY}" stroke-width="1.3" stroke-linecap="round"/>`
      + `<circle cx="31" cy="24" r="8.2" fill="${GREEN}"/>`
      + `<path d="M25 18 C22 12 26 11 28 16 M29 16 C28 10 32 10 32 16" stroke="${RED}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
      + `<polygon points="38,21 47,24.5 38,28" fill="${GOLD}"/>`
      + `<circle cx="33.5" cy="22.5" r="2.2" fill="${IVORY}"/>`
      + `<circle cx="34.1" cy="22.5" r="1.1" fill="${INK}"/>`
      + `<path d="M26 58 L24 68 M34 58 L36 68 M21 68 L28 68 M32 68 L39 68" stroke="${GOLD}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  const compact = rank === 7 || rank === 9;
  return STICK_LAYOUT[rank].map(([x, y, c]) => stick(x, y, c, compact)).join('');
}

const WIND_CHARS = { we: ['東', 'E'], ws: ['南', 'S'], ww: ['西', 'W'], wn: ['北', 'N'] };
const windFace = (tile) =>
  text(WIND_CHARS[tile][1], 11, 15, 10, '#857a66', 700, SANS)
  + text(WIND_CHARS[tile][0], 30, 56, 42, INK, 700);

function dragonFace(tile) {
  if (tile === 'dr') return text('中', 30, 56, 45, RED, 700);
  if (tile === 'dg') return text('發', 30, 56, 43, GREEN, 700);
  // Classic Hong Kong White Dragon (白板) double-frame with corner accents
  return `<rect x="12" y="14" width="36" height="52" rx="4" fill="none" stroke="${BLUE}" stroke-width="3.2"/>`
    + `<rect x="17.5" y="19.5" width="25" height="41" rx="2" fill="none" stroke="${BLUE}" stroke-width="1.3"/>`
    + `<path d="M12 22 H17.5 M42.5 22 H48 M12 58 H17.5 M42.5 58 H48 M22 14 V19.5 M38 14 V19.5 M22 60.5 V66 M38 60.5 V66" stroke="${BLUE}" stroke-width="1.4"/>`;
}

const FLOWER_CHARS = ['春', '夏', '秋', '冬', '梅', '蘭', '菊', '竹'];
function flowerFace(tile) {
  const n = Number(tile[1]);
  const color = n <= 4 ? RED : GREEN;
  // The small number is the seat the flower belongs to (1 = East dealer ... 4).
  const seat = ((n - 1) % 4) + 1;
  return text(String(seat), 12, 16, 11, color, 700, SANS)
    + text(FLOWER_CHARS[n - 1], 30, 52, 36, color, 700)
    + `<circle cx="48" cy="67" r="4.2" fill="none" stroke="${color}" stroke-width="1.3"/>`
    + `<circle cx="48" cy="67" r="1.5" fill="${color}"/>`;
}

function faceFor(tile) {
  if (tile[0] === 'f') return flowerFace(tile);
  if (WIND_CHARS[tile]) return windFace(tile);
  if (tile === 'dr' || tile === 'dg' || tile === 'dw') return dragonFace(tile);
  const rank = Number(tile[1]);
  if (tile[0] === 'c') return characterFace(rank);
  if (tile[0] === 'd') return dotFace(rank);
  if (tile[0] === 'b') return bambooFace(rank);
  throw new Error(`Unknown tile ${tile}`);
}

const svgCache = new Map();

/**
 * SVG markup for one 3D Hong Kong ivory-and-jade tile (or 'back'). Pure and cached.
 * ViewBox 0 0 66 88: 60x80 front face with 6px bottom-right 3D ivory+jade extrusion.
 */
export function tileSvg(tile) {
  let svg = svgCache.get(tile);
  if (!svg) {
    if (tile === 'back') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 66 88" aria-hidden="true" focusable="false">`
        // Deep jade lower backing edge
        + '<rect x="4" y="5" width="60" height="80" rx="8" fill="#0d3d25"/>'
        // Mid jade thickness
        + '<rect x="2.5" y="3" width="60" height="80" rx="8" fill="#155c39"/>'
        // Top jade back face
        + '<rect x="1" y="1" width="60" height="80" rx="8" fill="#1d744a" stroke="#0f472c" stroke-width="1.2"/>'
        // Subtle glossy sheen
        + '<rect x="3" y="3" width="56" height="34" rx="6" fill="#ffffff" opacity="0.09"/>'
        // Ornate inset border
        + '<rect x="7" y="7" width="48" height="68" rx="4" fill="none" stroke="#8fd4b1" stroke-width="1.4" opacity="0.7"/>'
        + '<rect x="11" y="11" width="40" height="60" rx="2.5" fill="none" stroke="#8fd4b1" stroke-width="0.9" opacity="0.45"/>'
        + '</svg>';
    } else {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 66 88" aria-hidden="true" focusable="false">`
        // Jade backing layer (visible at bottom-right edge)
        + '<rect x="4.5" y="5.5" width="60" height="80" rx="8" fill="#165e3b"/>'
        // Warm bone/ivory middle thickness
        + '<rect x="2.5" y="3" width="60" height="80" rx="8" fill="#dfd3b6"/>'
        // Main ivory face
        + `<rect x="1" y="1" width="60" height="80" rx="8" fill="${IVORY}" stroke="#b8aa8d" stroke-width="1.2"/>`
        // Subtle lower-half warm shading for carved depth
        + '<path d="M2 52 H60 V73 Q60 80 53 80 H9 Q2 80 2 73 Z" fill="#e6d8b9" opacity="0.32"/>'
        // Crisp top-left specular bevel
        + '<path d="M8 2.4 H53 Q59.6 2.4 59.6 9 V12 M2.4 72 V9 Q2.4 2.4 9 2.4" fill="none" stroke="#ffffff" stroke-width="1.6" opacity="0.85"/>'
        + `<g transform="translate(1,1)">${faceFor(tile)}</g>`
        + '</svg>';
    }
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
