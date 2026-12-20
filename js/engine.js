/**
 * Hong Kong mahjong engine (single module).
 *
 * Contents: tiles, hands data, seeded wall, hand decomposition, scoring,
 * payout, rules state machine, player view, and the simple AI.
 * Pure logic: no DOM, no Date, no Math.random.
 *
 * Tile ids:
 *   numbered: c1..c9 (characters), d1..d9 (dots), b1..b9 (bamboo)
 *   winds:    we ws ww wn (East, South, West, North)
 *   dragons:  dr dg dw (Red, Green, White)
 *   flowers:  f1..f8 (f1-f4 seasons, f5-f8 plants)
 */

// ============================================================
// Tiles
// ============================================================

export const SUITS = ['c', 'd', 'b'];
export const WINDS = ['we', 'ws', 'ww', 'wn'];
export const DRAGONS = ['dr', 'dg', 'dw'];
export const FLOWERS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'];

/** The 34 non-flower tile kinds in canonical order. */
export const KINDS = [
  ...SUITS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => `${s}${v}`)),
  ...WINDS,
  ...DRAGONS,
];

/** The full 144-tile set: 4 copies of each kind plus the 8 flowers. */
export const ALL_TILES = [...KINDS.flatMap((k) => [k, k, k, k]), ...FLOWERS];

export const isNumbered = (t) => /^[cdb][1-9]$/.test(t);
export const isWind = (t) => WINDS.includes(t);
export const isDragon = (t) => DRAGONS.includes(t);
export const isHonor = (t) => isWind(t) || isDragon(t);
export const isFlower = (t) => FLOWERS.includes(t);
export const rankOf = (t) => Number(t[1]);
export const suitOf = (t) => (isNumbered(t) ? t[0] : null);
export const isTerminal = (t) => isNumbered(t) && (rankOf(t) === 1 || rankOf(t) === 9);
export const isTerminalOrHonor = (t) => isTerminal(t) || isHonor(t);

export const nextSeat = (seat) => (seat + 1) % 4;

/** Wind of a seat relative to the dealer (dealer is East). */
export const seatWind = (seat, dealer) => WINDS[(seat - dealer + 4) % 4];

/** Count occurrences of each tile id. */
export function countTiles(tiles) {
  const counts = {};
  for (const t of tiles) counts[t] = (counts[t] || 0) + 1;
  return counts;
}

/** Sort tiles into canonical order (numbered, winds, dragons, flowers). */
export function sortTiles(tiles) {
  const index = (t) => (isFlower(t) ? KINDS.length + FLOWERS.indexOf(t) : KINDS.indexOf(t));
  return [...tiles].sort((a, b) => index(a) - index(b));
}

// ============================================================
// Hands data (single source of truth for faan values)
// ============================================================

export const MAX_FAAN = 13;
export const DIFFICULTIES = ['easy', 'medium', 'hard'];

export const HANDS = [
  { id: 'chickenHand', name: 'Chicken hand', category: 'Basic', faan: 0,
    description: 'A winning hand with no scoring elements at all.',
    example: 'Any complete hand that earns no items below.' },
  { id: 'commonHand', name: 'Common hand', category: 'Basic', faan: 1,
    description: 'Four chows and a pair.',
    example: '1-2-3 Char, 4-5-6 Char, 7-8-9 Char, 2-3-4 Dot, East East' },
  { id: 'allPungs', name: 'All pungs', category: 'Basic', faan: 3,
    description: 'Four pungs (or kongs) and a pair.',
    example: '1 Char x3, 5 Dot x3, 9 Bam x3, 7 Bam x3, White White' },
  { id: 'mixedOneSuit', name: 'Mixed one suit', category: 'Basic', faan: 3,
    description: 'Only one suit plus honors.',
    example: '1-2-3 Dot, 4-5-6 Dot, 7-8-9 Dot, East x3, Red Red' },
  { id: 'pureOneSuit', name: 'Pure one suit', category: 'Basic', faan: 7,
    description: 'Only one suit and no honors.',
    example: '1-1 Char pair, 2-2-2, 3-4-5, 5-6-7, 7-8-9 Char' },
  { id: 'mixedTerminals', name: 'Mixed terminals', category: 'Basic', faan: 4,
    description: 'Every tile is a terminal (1 or 9) or an honor (all pungs/kongs and a pair, mixing terminals and honors).',
    example: '1 Char x3, 9 Dot x3, 1 Bam x3, East x3, Red Red' },

  { id: 'dragonPung', name: 'Dragon pung', category: 'Dragons', faan: 1,
    description: 'Each pung of Red, Green or White dragon scores 1 faan.',
    example: 'Green x3' },
  { id: 'smallThreeDragons', name: 'Small three dragons', category: 'Dragons', faan: 5,
    description: 'Two dragon pungs and a dragon pair.',
    example: 'Red x3, Green x3, White White' },
  { id: 'bigThreeDragons', name: 'Big three dragons', category: 'Dragons', faan: 8,
    description: 'Three dragon pungs.',
    example: 'Red x3, Green x3, White x3' },

  { id: 'seatWindPung', name: 'Seat wind pung', category: 'Winds', faan: 1,
    description: 'Pung of your seat wind (relative to the dealer, who is East).',
    example: 'West x3 when you sit West' },
  { id: 'prevailingWindPung', name: 'Prevailing wind pung', category: 'Winds', faan: 1,
    description: 'Pung of the prevailing wind of the round.',
    example: 'East x3 in an East round' },
  { id: 'smallFourWinds', name: 'Small four winds', category: 'Winds', faan: 6,
    description: 'Three wind pungs and a wind pair.',
    example: 'East x3, South x3, West x3, North North' },
  { id: 'bigFourWinds', name: 'Big four winds', category: 'Winds', faan: 13, limit: true,
    description: 'Four wind pungs. Scores the 13 faan limit.',
    example: 'East x3, South x3, West x3, North x3, 1 Char pair' },

  { id: 'concealedHand', name: 'Concealed hand', category: 'Concealment', faan: 1,
    description: 'No exposed sets, and the winning tile came from a discard.',
    example: 'Closed hand, win on another player\'s discard' },
  { id: 'selfDrawn', name: 'Self-drawn', category: 'Concealment', faan: 1,
    description: 'Win by drawing your own tile, with at least one exposed set.',
    example: 'Exposed pung of 5 Dot, win on a self-draw' },
  { id: 'concealedSelfDrawn', name: 'Concealed and self-drawn', category: 'Concealment', faan: 3,
    description: 'No exposed sets, and win by self-draw.',
    example: 'Closed hand, win on a self-draw' },
  { id: 'threeConcealedPungs', name: 'Three concealed pungs', category: 'Concealment', faan: 3,
    description: 'Three concealed pungs or kongs.',
    example: '3 Char x3 (closed), 6 Dot x3 (closed), North x3 (closed)' },
  { id: 'fourConcealedPungs', name: 'Four concealed pungs', category: 'Concealment', faan: 13, limit: true,
    description: 'Four concealed pungs (or concealed kongs). Scores the 13 faan limit.',
    example: 'Four closed pungs and a pair' },

  { id: 'lastTileDraw', name: 'Last tile from the wall', category: 'Situational', faan: 1,
    description: 'Self-draw on the last tile of the wall.',
    example: 'Win by drawing the final wall tile' },
  { id: 'lastDiscard', name: 'Last discard', category: 'Situational', faan: 1,
    description: 'Win on the final discard of the hand.',
    example: 'Win on the last tile discarded before the wall runs out' },
  { id: 'robbingKong', name: 'Robbing the kong', category: 'Situational', faan: 1,
    description: 'Win on a tile another player adds to a pung to form a kong. The kong player pays. '
      + 'A concealed kong can only be robbed for thirteen orphans.',
    example: 'Opponent adds a tile to an exposed pung; you win on it' },
  { id: 'kongReplacement', name: 'Kong replacement', category: 'Situational', faan: 1,
    description: 'Win on the replacement tile drawn after declaring a kong.',
    example: 'Declare a kong, win on the replacement draw' },

  { id: 'ownFlower', name: 'Own flower', category: 'Flowers', faan: 1,
    description: 'Each flower matching your seat (seat 1: flowers 1 and 5, seat 2: 2 and 6, and so on).',
    example: 'Flower 1 when you are East' },
  { id: 'flowerSet', name: 'Set of four flowers', category: 'Flowers', faan: 2,
    description: 'All four seasons, or all four plants.',
    example: 'Flowers 1, 2, 3, 4' },
  { id: 'noFlowers', name: 'No flowers', category: 'Flowers', faan: 1,
    description: 'Win with no flowers at all.',
    example: 'No flower tiles held' },
  { id: 'allFlowers', name: 'All eight flowers', category: 'Flowers', faan: 13, limit: true,
    description: 'All eight flowers. Scores the 13 faan limit.',
    example: 'Flowers 1 through 8' },

  { id: 'thirteenOrphans', name: 'Thirteen orphans', category: 'Limit', faan: 13, limit: true,
    description: 'One of each terminal and honor, plus a duplicate of one of them.',
    example: '1 and 9 of each suit, all four winds, all three dragons, one pair' },
  { id: 'allHonors', name: 'All honors', category: 'Limit', faan: 13, limit: true,
    description: 'Every tile is a wind or dragon.',
    example: 'East x3, South x3, Red x3, White x3, Green Green' },
  { id: 'allTerminals', name: 'All terminals', category: 'Limit', faan: 13, limit: true,
    description: 'Every tile is a terminal (1 or 9).',
    example: '1 Char x3, 9 Char x3, 1 Dot x3, 9 Bam x3, 1 Bam 1 Bam' },
  { id: 'nineGates', name: 'Nine gates', category: 'Limit', faan: 13, limit: true,
    description: 'One suit, 1112345678999 plus any one tile of that suit.',
    example: '1 1 1 2 3 4 5 6 7 8 9 9 9 plus any Bam' },
  { id: 'eighteenArhats', name: 'Eighteen arhats', category: 'Limit', faan: 13, limit: true,
    description: 'Four kongs and a pair.',
    example: 'Four kongs and a pair' },
  { id: 'heavenlyHand', name: 'Heavenly hand', category: 'Limit', faan: 13, limit: true,
    description: 'The dealer wins on the initial 14 tiles, before any discard.',
    example: 'Dealer deals a complete hand' },
  { id: 'earthlyHand', name: 'Earthly hand', category: 'Limit', faan: 13, limit: true,
    description: 'A non-dealer wins on the very first discard of the hand.',
    example: 'Win on the first discard of the hand' },
];

/** id -> faan lookup used by scoring. */
export const HAND_FAAN = Object.fromEntries(HANDS.map((h) => [h.id, h.faan]));

// ============================================================
// Wall (seeded shuffle)
// ============================================================

/**
 * Small seeded PRNG (mulberry32). Returns a function producing floats in [0, 1).
 * @param {number} seed
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle that returns a new array. */
export function shuffle(items, rng) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A shuffled 144-tile wall. The same seed always gives the same wall. */
export function createWall(seed) {
  return shuffle(ALL_TILES, mulberry32(seed));
}

// ============================================================
// Hand decomposition
// ============================================================

/**
 * Enumerate every way to split a concealed hand into the sets still needed
 * (4 minus exposed melds) plus one pair.
 *
 * Returns [{ pair, sets: [{ type: 'pung'|'chow', tiles: [...] }] }].
 * Returns [] when the tile count does not match the number of sets needed.
 *
 * @param {string[]} concealed
 * @param {{type:string}[]} melds
 */
export function decompose(concealed, melds) {
  const need = 4 - melds.length;
  if (need < 0 || concealed.length !== need * 3 + 2) return [];

  const counts = {};
  for (const t of concealed) counts[t] = (counts[t] || 0) + 1;

  const results = [];
  for (const pair of KINDS) {
    if ((counts[pair] || 0) < 2) continue;
    counts[pair] -= 2;
    collectSets(counts, need, [], (sets) => {
      results.push({ pair, sets: sets.map((s) => ({ type: s.type, tiles: [...s.tiles] })) });
    });
    counts[pair] += 2;
  }
  return results;
}

function firstKind(counts) {
  for (const k of KINDS) if (counts[k] > 0) return k;
  return null;
}

/** Depth-first search: always consume the smallest remaining kind first. */
function collectSets(counts, need, sets, onComplete) {
  const k = firstKind(counts);
  if (k === null) {
    if (need === 0) onComplete(sets);
    return;
  }
  if (need === 0) return;

  if (counts[k] >= 3) {
    counts[k] -= 3;
    sets.push({ type: 'pung', tiles: [k, k, k] });
    collectSets(counts, need - 1, sets, onComplete);
    sets.pop();
    counts[k] += 3;
  }

  if (isNumbered(k) && rankOf(k) <= 7) {
    const suit = suitOf(k);
    const r = rankOf(k);
    const b = `${suit}${r + 1}`;
    const c = `${suit}${r + 2}`;
    if ((counts[b] || 0) > 0 && (counts[c] || 0) > 0) {
      counts[k] -= 1;
      counts[b] -= 1;
      counts[c] -= 1;
      sets.push({ type: 'chow', tiles: [k, b, c] });
      collectSets(counts, need - 1, sets, onComplete);
      sets.pop();
      counts[k] += 1;
      counts[b] += 1;
      counts[c] += 1;
    }
  }
}

// ============================================================
// Scoring
// ============================================================

const ORPHANS = ['c1', 'c9', 'd1', 'd9', 'b1', 'b9', ...WINDS, ...DRAGONS];
/** Base of 1112345678999, indexed by rank (index 0 unused). */
const GATE_BASE = [0, 3, 1, 1, 1, 1, 1, 1, 1, 3];

const item = (id) => ({ id, faan: HAND_FAAN[id] });

/**
 * Score a complete winning hand.
 *
 * @param {{concealed: string[], melds: {type:string, tiles:string[], concealed?:boolean}[]}} hand
 *   concealed must include the winning tile.
 * @param {{seat:number, selfDrawn:boolean, seatWind:string, prevailingWind:string,
 *   flowers:string[], lastTile?:boolean, lastDiscard?:boolean, robbingKong?:boolean,
 *   kongReplacement?:boolean, heavenly?:boolean, earthly?:boolean}} ctx
 * @returns {null | {faan:number, items:{id:string,faan:number}[], limit:boolean}}
 *   null when the hand is not a winning hand.
 */
export function scoreWin(hand, ctx) {
  const tiles = [...hand.concealed, ...hand.melds.flatMap((m) => m.tiles)];
  const noMelds = hand.melds.length === 0;

  if (noMelds && thirteenOrphans(tiles)) return resultOf([item('thirteenOrphans')]);
  if (noMelds && nineGates(tiles)) return resultOf([item('nineGates')]);

  const decompositions = decompose(hand.concealed, hand.melds);
  if (decompositions.length === 0) return null;

  const whole = [];
  if (tiles.every(isHonor)) whole.push(item('allHonors'));
  else if (tiles.every(isTerminal)) whole.push(item('allTerminals'));
  if (hand.melds.length === 4 && hand.melds.every((m) => m.type === 'kong')) {
    whole.push(item('eighteenArhats'));
  }
  if ((ctx.flowers || []).length === 8) whole.push(item('allFlowers'));
  if (ctx.heavenly) whole.push(item('heavenlyHand'));
  if (ctx.earthly) whole.push(item('earthlyHand'));
  if (whole.length > 0) return resultOf(whole);

  let best = null;
  for (const d of decompositions) {
    const items = decompositionItems(hand, d, ctx, tiles);
    const sum = items.reduce((a, i) => a + i.faan, 0);
    if (best === null || sum > best.sum) best = { items, sum };
  }
  return resultOf(best.items);
}

function resultOf(items) {
  const limit = items.some((i) => i.faan >= MAX_FAAN);
  const sum = items.reduce((a, i) => a + i.faan, 0);
  return { faan: limit ? MAX_FAAN : Math.min(sum, MAX_FAAN), items, limit };
}

function thirteenOrphans(tiles) {
  if (tiles.length !== 14) return false;
  const counts = countTiles(tiles);
  return tiles.every((t) => ORPHANS.includes(t)) && ORPHANS.every((k) => counts[k] >= 1);
}

function nineGates(tiles) {
  if (tiles.length !== 14 || !isNumbered(tiles[0])) return false;
  const suit = suitOf(tiles[0]);
  if (!tiles.every((t) => suitOf(t) === suit)) return false;
  const counts = Array(10).fill(0);
  for (const t of tiles) counts[Number(t[1])] += 1;
  let extra = 0;
  for (let rank = 1; rank <= 9; rank += 1) {
    const diff = counts[rank] - GATE_BASE[rank];
    if (diff < 0) return false;
    extra += diff;
  }
  return extra === 1;
}

/** Items earned by one particular split of the hand into sets and a pair. */
function decompositionItems(hand, d, ctx, tiles) {
  const sets = [
    ...d.sets.map((s) => ({ type: s.type, tiles: s.tiles, concealed: true })),
    ...hand.melds.map((m) => ({ type: m.type, tiles: m.tiles, concealed: Boolean(m.concealed) })),
  ];
  const pungs = sets.filter((s) => s.type !== 'chow');
  const chows = sets.filter((s) => s.type === 'chow');
  const exposed = hand.melds.some((m) => !m.concealed);
  const items = [];
  const add = (id) => items.push(item(id));

  // Winds
  const windPungs = pungs.map((s) => s.tiles[0]).filter(isWind);
  if (windPungs.length === 4) {
    add('bigFourWinds');
  } else if (windPungs.length === 3 && isWind(d.pair)) {
    add('smallFourWinds');
  } else {
    for (const w of windPungs) {
      if (w === ctx.seatWind) add('seatWindPung');
      if (w === ctx.prevailingWind) add('prevailingWindPung');
    }
  }

  // Dragons
  const dragonPungs = pungs.map((s) => s.tiles[0]).filter(isDragon).length;
  if (dragonPungs === 3) {
    add('bigThreeDragons');
  } else if (dragonPungs === 2 && isDragon(d.pair)) {
    add('smallThreeDragons');
  } else {
    for (let i = 0; i < dragonPungs; i += 1) add('dragonPung');
  }

  // Sets structure & Mixed Terminals (all tiles are 1, 9, or honor; replaces All Pungs)
  const isMixedTerminals = tiles.every(isTerminalOrHonor);
  if (chows.length === 4) add('commonHand');
  if (isMixedTerminals) add('mixedTerminals');
  else if (pungs.length === 4) add('allPungs');

  // Suits
  const suits = new Set(tiles.filter(isNumbered).map((t) => suitOf(t)));
  if (suits.size === 1) add(tiles.some(isHonor) ? 'mixedOneSuit' : 'pureOneSuit');

  // Concealment (a pung completed by another player's discard is not concealed)
  let concealedPungs = pungs.filter((s) => s.concealed).length;
  if (!ctx.selfDrawn && ctx.winningTile) {
    const winTileInPairOrChow =
      d.pair === ctx.winningTile ||
      d.sets.some((s) => s.type === 'chow' && s.tiles.includes(ctx.winningTile));
    if (!winTileInPairOrChow && d.sets.some((s) => s.type === 'pung' && s.tiles[0] === ctx.winningTile)) {
      concealedPungs = Math.max(0, concealedPungs - 1);
    }
  }
  if (concealedPungs === 4) add('fourConcealedPungs');
  else if (concealedPungs === 3) add('threeConcealedPungs');

  if (ctx.selfDrawn) add(exposed ? 'selfDrawn' : 'concealedSelfDrawn');
  else if (!exposed) add('concealedHand');

  // Situational
  if (ctx.lastTile) add('lastTileDraw');
  if (ctx.lastDiscard) add('lastDiscard');
  if (ctx.robbingKong) add('robbingKong');
  if (ctx.kongReplacement) add('kongReplacement');

  // Flowers (own flower follows seat wind: East=1/5, South=2/6, West=3/7, North=4/8)
  const flowers = ctx.flowers || [];
  const windIdx = WINDS.indexOf(ctx.seatWind);
  const seatNum = (windIdx !== -1 ? windIdx : ctx.seat) + 1;
  const own = [`f${seatNum}`, `f${seatNum + 4}`];
  for (const f of flowers) if (own.includes(f)) add('ownFlower');
  if (['f1', 'f2', 'f3', 'f4'].every((f) => flowers.includes(f))) add('flowerSet');
  if (['f5', 'f6', 'f7', 'f8'].every((f) => flowers.includes(f))) add('flowerSet');
  if (flowers.length === 0) add('noFlowers');

  return items;
}

// ============================================================
// Payout
// ============================================================

/** Points for a hand of the given faan: 2^faan, with faan capped at the limit. */
export function pointsForFaan(faan) {
  return 2 ** Math.min(Math.max(faan, 0), MAX_FAAN);
}

/**
 * Settlement for one hand. Returns the score change for seats 0-3; it sums to zero.
 * Discard win: the discarder pays the full amount.
 * Self-draw: each of the other three players pays the full amount.
 */
export function settle({ winner, discarder = null, faan, selfDrawn }) {
  const p = pointsForFaan(faan);
  const deltas = [0, 0, 0, 0];
  if (selfDrawn) {
    for (let seat = 0; seat < 4; seat += 1) {
      if (seat !== winner) deltas[seat] -= p;
    }
    deltas[winner] += 3 * p;
  } else {
    deltas[discarder] -= p;
    deltas[winner] += p;
  }
  return deltas;
}

/** Faan-to-points table for the reference page. */
export function payoutTable() {
  return Array.from({ length: MAX_FAAN + 1 }, (_, faan) => ({ faan, points: pointsForFaan(faan) }));
}

// ============================================================
// Rules state machine
// ============================================================

/*
 * Game state (plain JSON, no DOM):
 *   phase: 'discard' (turn player must discard) | 'claim' (others respond) | 'over'
 *   claim: { kind, tile, discarder, pending: seats yet to respond, responses: {seat: action} } | null
 *     kind 'discard':       others may win / kong / pung / chow the discarded tile
 *     kind 'addKong':       others may rob the tile added to an exposed pung
 *     kind 'concealedKong': others may rob a concealed kong (thirteen orphans only)
 *     For kong kinds, `discarder` is the seat declaring the kong (it pays if robbed),
 *     and `pending` only lists seats that can legally rob.
 *   justDrew: true when the turn player may declare a self-draw win
 *   replacementDraw: true when the turn player's last draw was a kong replacement
 * Seats are 0..3. Seat 0 is the human in the UI.
 *
 * Kongs: exposed (claim a discard while holding three), concealed (hold four on
 * your turn), or added (add the fourth tile to your exposed pung on your turn).
 * Each kong draws a replacement tile from the back of the wall. A kong needs at
 * least one tile left in the wall.
 */

const clone = (value) => JSON.parse(JSON.stringify(value));
const SEATS = [0, 1, 2, 3];

/**
 * @param {{seed?:number, minFaan?:number, difficulty?:string, dealer?:number, prevailingWind?:string, scores?:number[]}} [options]
 */
export function createGame({
  seed = 1,
  minFaan = 3,
  difficulty = 'medium',
  dealer = 0,
  prevailingWind = 'we',
  scores = [0, 0, 0, 0],
} = {}) {
  if (!Number.isInteger(minFaan) || minFaan < 0 || minFaan > MAX_FAAN) {
    throw new RangeError(`minFaan must be an integer from 0 to ${MAX_FAAN}`);
  }
  if (!DIFFICULTIES.includes(difficulty)) {
    throw new RangeError(`difficulty must be one of: ${DIFFICULTIES.join(', ')}`);
  }
  const s = {
    seed,
    minFaan,
    difficulty,
    dealer,
    prevailingWind,
    scores: [...scores],
    wall: createWall(seed),
    hands: [[], [], [], []],
    melds: [[], [], [], []],
    flowers: [[], [], [], []],
    discards: [[], [], [], []],
    phase: 'discard',
    turn: dealer,
    justDrew: true,
    lastDrawnTile: null,
    claim: null,
    lastDiscard: null,
    totalDiscards: 0,
    lastDrawWasLast: false,
    discardWasLast: false,
    replacementDraw: false,
    result: null,
  };
  for (let i = 0; i < 13; i += 1) {
    for (const seat of SEATS) s.hands[seat].push(s.wall.shift());
  }
  s.hands[dealer].push(s.wall.shift());
  for (const seat of SEATS) replaceFlowers(s, seat);
  s.lastDrawnTile = s.hands[dealer][s.hands[dealer].length - 1] || null;
  return s;
}

/**
 * Move flowers out of a hand and replace each from the end of the wall.
 * Returns false if a flower was drawn when the wall was empty (triggers exhaustive draw).
 */
function replaceFlowers(s, seat) {
  let idx;
  while ((idx = s.hands[seat].findIndex((t) => t[0] === 'f')) !== -1) {
    const [flower] = s.hands[seat].splice(idx, 1);
    s.flowers[seat].push(flower);
    if (s.wall.length === 0) return false;
    s.hands[seat].push(s.wall.pop());
  }
  return true;
}

/** Draw from the front of the wall. Returns false when the wall is exhausted (including flower replacement). */
function drawTile(s, seat) {
  if (s.wall.length === 0) return false;
  s.hands[seat].push(s.wall.shift());
  if (!replaceFlowers(s, seat)) return false;
  s.lastDrawnTile = s.hands[seat][s.hands[seat].length - 1] || null;
  s.lastDrawWasLast = s.wall.length === 0;
  s.replacementDraw = false;
  return true;
}

/** Kong replacement: draw from the back of the wall. Returns false if flower replacement exhausts the wall. */
function drawReplacement(s, seat) {
  if (s.wall.length === 0) return false;
  s.hands[seat].push(s.wall.pop());
  if (!replaceFlowers(s, seat)) return false;
  s.lastDrawnTile = s.hands[seat][s.hands[seat].length - 1] || null;
  s.lastDrawWasLast = s.wall.length === 0;
  s.replacementDraw = true;
  return true;
}

/** Remove `n` copies of `tile` from a hand in place. */
function removeFromHand(hand, tile, n) {
  for (let i = 0; i < n; i += 1) hand.splice(hand.indexOf(tile), 1);
}

/** True while other players may rob a kong that is being declared. */
function isRobWindow(s) {
  return s.phase === 'claim' && Boolean(s.claim)
    && (s.claim.kind === 'addKong' || s.claim.kind === 'concealedKong');
}

function startTurn(s, seat) {
  s.turn = seat;
  s.claim = null;
  if (!drawTile(s, seat)) {
    endExhaustive(s);
    return;
  }
  s.phase = 'discard';
  s.justDrew = true;
}

function endExhaustive(s) {
  s.phase = 'over';
  s.claim = null;
  s.result = {
    draw: true,
    winner: null,
    selfDrawn: false,
    discarder: null,
    tile: null,
    faan: 0,
    items: [],
    limit: false,
    points: 0,
    deltas: [0, 0, 0, 0],
    winningHand: null,
    revealedHands: s.hands,
  };
}

function buildCtx(s, seat, selfDrawn, winningTile = null) {
  const robbing = !selfDrawn && isRobWindow(s);
  return {
    seat,
    selfDrawn,
    winningTile: selfDrawn ? null : winningTile,
    seatWind: seatWind(seat, s.dealer),
    prevailingWind: s.prevailingWind,
    flowers: s.flowers[seat],
    lastTile: selfDrawn && s.lastDrawWasLast,
    lastDiscard: !selfDrawn && !robbing && s.discardWasLast,
    robbingKong: robbing,
    kongReplacement: selfDrawn && Boolean(s.replacementDraw),
    heavenly: selfDrawn && seat === s.dealer && s.totalDiscards === 0 && s.melds[seat].length === 0,
    earthly: !selfDrawn && !robbing && seat !== s.dealer && s.totalDiscards === 1,
  };
}

/** Winning result if concealed tiles win and meet the minimum; otherwise null. */
function winFor(s, seat, concealed, selfDrawn, winningTile = null) {
  const result = scoreWin({ concealed, melds: s.melds[seat] }, buildCtx(s, seat, selfDrawn, winningTile));
  return result && result.faan >= s.minFaan ? result : null;
}

/**
 * Score a potential win without changing state. Used by the UI for
 * "below minimum" feedback. Returns null when the hand is not a win at all.
 */
export function previewWin(state, seat, { tile = null, selfDrawn = false } = {}) {
  const concealed = selfDrawn ? state.hands[seat] : [...state.hands[seat], tile];
  const result = scoreWin({ concealed, melds: state.melds[seat] }, buildCtx(state, seat, selfDrawn, tile));
  return result ? { ...result, meetsMinimum: result.faan >= state.minFaan } : null;
}

/** Chow options for a discard: each option is the two hand tiles that form a run with it. */
export function chowOptions(hand, tile) {
  if (!isNumbered(tile)) return [];
  const suit = suitOf(tile);
  const r = rankOf(tile);
  const runs = [[r - 2, r - 1], [r - 1, r + 1], [r + 1, r + 2]];
  return runs
    .filter(([a, b]) => a >= 1 && b <= 9)
    .map(([a, b]) => [`${suit}${a}`, `${suit}${b}`])
    .filter(([a, b]) => hand.includes(a) && hand.includes(b));
}

/**
 * Legal actions for a seat in the current state.
 * Turn player: selfWin, concealedKong {tile}, addKong {tile}, discard {tile}.
 * Claiming a discard: win, kong, pung, chow {tiles}, pass.
 * Robbing a kong: win, pass.
 */
export function getLegalActions(state, seat) {
  if (state.phase === 'discard' && state.turn === seat) {
    const actions = [
      ...kongActions(state, seat),
      ...[...new Set(state.hands[seat])].map((tile) => ({ type: 'discard', tile })),
    ];
    if (state.justDrew && winFor(state, seat, state.hands[seat], true)) {
      actions.unshift({ type: 'selfWin' });
    }
    return actions;
  }
  if (state.phase === 'claim' && state.claim.pending.includes(seat)) {
    return claimActions(state, seat);
  }
  return [];
}

/** Concealed and added kongs the turn player may declare (only right after a draw). */
function kongActions(s, seat) {
  if (!s.justDrew || s.wall.length === 0) return [];
  const hand = s.hands[seat];
  const counts = countTiles(hand);
  const actions = [];
  if (s.melds[seat].length < 4) {
    for (const tile of KINDS) {
      if (counts[tile] === 4) actions.push({ type: 'concealedKong', tile });
    }
  }
  for (const m of s.melds[seat]) {
    if (m.type === 'pung' && !m.concealed && counts[m.tiles[0]] >= 1) {
      actions.push({ type: 'addKong', tile: m.tiles[0] });
    }
  }
  return actions;
}

/** Winning result if `seat` may rob the kong in the current rob window; otherwise null. */
function robWin(s, seat) {
  const r = winFor(s, seat, [...s.hands[seat], s.claim.tile], false, s.claim.tile);
  if (!r) return null;
  if (s.claim.kind === 'concealedKong' && !r.items.some((i) => i.id === 'thirteenOrphans')) return null;
  return r;
}

function claimActions(s, seat) {
  if (isRobWindow(s)) {
    return robWin(s, seat) ? [{ type: 'win' }, { type: 'pass' }] : [{ type: 'pass' }];
  }
  const tile = s.claim.tile;
  const hand = s.hands[seat];
  const canMeld = s.melds[seat].length < 4 && s.wall.length > 0;
  const held = hand.filter((t) => t === tile).length;
  const actions = [];
  if (winFor(s, seat, [...hand, tile], false, tile)) actions.push({ type: 'win' });
  if (canMeld && held >= 3) actions.push({ type: 'kong' });
  if (canMeld && held >= 2) actions.push({ type: 'pung' });
  if (canMeld && seat === nextSeat(s.claim.discarder)) {
    for (const tiles of chowOptions(hand, tile)) actions.push({ type: 'chow', tiles });
  }
  actions.push({ type: 'pass' });
  return actions;
}

function sameAction(a, b) {
  if (a.type !== b.type) return false;
  if (a.type === 'discard' || a.type === 'concealedKong' || a.type === 'addKong') return a.tile === b.tile;
  if (a.type === 'chow') return sortTiles(a.tiles).join() === sortTiles(b.tiles).join();
  return true;
}

/**
 * Apply an action for a seat and return the new state. Throws if the action is not legal.
 * The input state is not mutated.
 */
export function applyAction(state, seat, action) {
  const legal = getLegalActions(state, seat);
  if (!legal.some((a) => sameAction(a, action))) {
    throw new Error(`Illegal action ${JSON.stringify(action)} for seat ${seat}`);
  }
  const s = clone(state);
  switch (action.type) {
    case 'discard':
      discard(s, seat, action.tile);
      break;
    case 'selfWin':
      finishWin(s, seat, true, null, null);
      break;
    case 'concealedKong':
      declareConcealedKong(s, seat, action.tile);
      break;
    case 'addKong':
      declareAddKong(s, seat, action.tile);
      break;
    default: {
      s.claim.pending = s.claim.pending.filter((x) => x !== seat);
      if (action.type !== 'pass') {
        s.claim.responses[seat] = action.type === 'chow'
          ? { type: 'chow', tiles: sortTiles(action.tiles) }
          : { type: action.type };
      }
      if (s.claim.pending.length === 0) resolveClaims(s);
    }
  }
  return s;
}

function declareConcealedKong(s, seat, tile) {
  removeFromHand(s.hands[seat], tile, 4);
  s.melds[seat].push({ type: 'kong', tiles: [tile, tile, tile, tile], concealed: true });
  openRobWindow(s, seat, tile, 'concealedKong');
}

function declareAddKong(s, seat, tile) {
  removeFromHand(s.hands[seat], tile, 1);
  const pung = s.melds[seat].find((m) => m.type === 'pung' && !m.concealed && m.tiles[0] === tile);
  pung.type = 'kong';
  pung.tiles.push(tile);
  openRobWindow(s, seat, tile, 'addKong');
}

/**
 * The kong is shown on the table immediately (so every tile stays accounted for).
 * Seats that can legally rob it get to respond; if none can, the kong completes now.
 */
function openRobWindow(s, seat, tile, kind) {
  s.justDrew = false;
  s.phase = 'claim';
  s.claim = { kind, tile, discarder: seat, pending: [], responses: {} };
  s.claim.pending = [1, 2, 3].map((offset) => (seat + offset) % 4).filter((x) => robWin(s, x));
  if (s.claim.pending.length === 0) completeKong(s, seat);
}

/** Finish a declared kong: the declarer draws a replacement and continues the turn. */
function completeKong(s, seat) {
  s.claim = null;
  s.turn = seat;
  if (!drawReplacement(s, seat)) {
    endExhaustive(s);
    return;
  }
  s.phase = 'discard';
  s.justDrew = true;
}

/** Undo a robbed kong and treat the robbed tile as discarded by the kong player. */
function robKong(s, winner) {
  const { tile, discarder: kongSeat, kind } = s.claim;
  const melds = s.melds[kongSeat];
  if (kind === 'addKong') {
    const kong = melds.find((m) => m.type === 'kong' && !m.concealed && m.tiles[0] === tile);
    kong.type = 'pung';
    kong.tiles.pop();
  } else {
    const idx = melds.findIndex((m) => m.type === 'kong' && m.concealed && m.tiles[0] === tile);
    melds.splice(idx, 1);
    s.hands[kongSeat].push(tile, tile, tile);
  }
  s.discards[kongSeat].push(tile);
  finishWin(s, winner, false, tile, kongSeat);
}

function discard(s, seat, tile) {
  const hand = s.hands[seat];
  hand.splice(hand.indexOf(tile), 1);
  s.discards[seat].push(tile);
  s.totalDiscards += 1;
  s.lastDiscard = { tile, seat };
  s.discardWasLast = s.wall.length === 0;
  s.justDrew = false;
  s.lastDrawnTile = null;
  s.replacementDraw = false;
  s.phase = 'claim';
  s.claim = {
    kind: 'discard',
    tile,
    discarder: seat,
    pending: [1, 2, 3].map((offset) => (seat + offset) % 4),
    responses: {},
  };
}

/**
 * Resolve all claims. Discard: win > kong/pung > chow (first seat after the
 * discarder wins ties). Rob window: the first robber wins, otherwise the kong completes.
 */
function resolveClaims(s) {
  const { tile, discarder, responses } = s.claim;
  const order = [1, 2, 3].map((offset) => (discarder + offset) % 4);

  const winner = order.find((x) => responses[x]?.type === 'win');
  if (isRobWindow(s)) {
    if (winner !== undefined) robKong(s, winner);
    else completeKong(s, discarder);
    return;
  }
  if (winner !== undefined) {
    finishWin(s, winner, false, tile, discarder);
    return;
  }
  const puncher = order.find((x) => responses[x]?.type === 'pung' || responses[x]?.type === 'kong');
  if (puncher !== undefined) {
    if (responses[puncher].type === 'kong') {
      meld(s, puncher, 'kong', [tile, tile, tile, tile], [tile, tile, tile], discarder);
      if (!drawReplacement(s, puncher)) {
        endExhaustive(s);
        return;
      }
      s.justDrew = true;
    } else {
      meld(s, puncher, 'pung', [tile, tile, tile], [tile, tile], discarder);
    }
    return;
  }
  const chower = order.find((x) => responses[x]?.type === 'chow');
  if (chower !== undefined) {
    const used = responses[chower].tiles;
    meld(s, chower, 'chow', sortTiles([...used, tile]), used, discarder);
    return;
  }
  startTurn(s, nextSeat(discarder));
}

function meld(s, seat, type, meldTiles, fromHand, discarder) {
  s.discards[discarder].pop();
  for (const t of fromHand) {
    const hand = s.hands[seat];
    hand.splice(hand.indexOf(t), 1);
  }
  s.melds[seat].push({ type, tiles: meldTiles, concealed: false });
  s.claim = null;
  s.turn = seat;
  s.phase = 'discard';
  s.justDrew = false;
  s.lastDrawnTile = null;
}

function finishWin(s, seat, selfDrawn, tile, discarder) {
  const robbedKong = !selfDrawn && isRobWindow(s);
  const winningHand = selfDrawn ? [...s.hands[seat]] : [...s.hands[seat], tile];
  const r = scoreWin({ concealed: winningHand, melds: s.melds[seat] }, buildCtx(s, seat, selfDrawn, tile));
  const deltas = settle({ winner: seat, discarder, faan: r.faan, selfDrawn });
  s.scores = s.scores.map((value, i) => value + deltas[i]);
  s.phase = 'over';
  s.claim = null;
  s.result = {
    draw: false,
    winner: seat,
    selfDrawn,
    robbedKong,
    discarder: selfDrawn ? null : discarder,
    tile: selfDrawn ? null : tile,
    faan: r.faan,
    items: r.items,
    limit: r.limit,
    points: pointsForFaan(r.faan),
    deltas,
    winningHand,
    revealedHands: s.hands,
  };
}

/**
 * Start the next hand. The dealer stays after a win by the dealer or a draw.
 * The prevailing wind advances when the deal wraps from seat 3 back to seat 0.
 */
export function nextHand(state, seed = state.seed + 1) {
  if (state.phase !== 'over') throw new Error('Current hand is not finished');
  const dealerStays = state.result.draw || state.result.winner === state.dealer;
  const dealer = dealerStays ? state.dealer : nextSeat(state.dealer);
  const wrapped = !dealerStays && state.dealer === 3;
  const prevailingWind = wrapped
    ? WINDS[(WINDS.indexOf(state.prevailingWind) + 1) % 4]
    : state.prevailingWind;
  return createGame({
    seed,
    minFaan: state.minFaan,
    difficulty: state.difficulty || 'medium',
    dealer,
    prevailingWind,
    scores: state.scores,
  });
}

// ============================================================
// Player view
// ============================================================

/**
 * The information a single seat is allowed to see. Other players' concealed
 * tiles and the wall contents are never included; only counts are.
 * Any seat, human, AI or remote, should receive its data through this function.
 */
export function getPlayerView(state, seat) {
  return {
    seat,
    phase: state.phase,
    turn: state.turn,
    dealer: state.dealer,
    prevailingWind: state.prevailingWind,
    minFaan: state.minFaan,
    difficulty: state.difficulty || 'medium',
    scores: [...state.scores],
    wallRemaining: state.wall.length,
    myHand: [...state.hands[seat]],
    lastDrawnTile: state.turn === seat && state.justDrew ? state.lastDrawnTile : null,
    handCounts: state.hands.map((h) => h.length),
    melds: state.melds.map((ms) => ms.map((m) => ({ ...m, tiles: [...m.tiles] }))),
    flowers: state.flowers.map((f) => [...f]),
    discards: state.discards.map((d) => [...d]),
    lastDiscard: state.lastDiscard ? { ...state.lastDiscard } : null,
    claim: state.claim
      ? {
          kind: state.claim.kind || 'discard',
          tile: state.claim.tile,
          discarder: state.claim.discarder,
          pending: [...state.claim.pending],
        }
      : null,
    justDrew: state.justDrew,
    result: state.phase === 'over' ? state.result : null,
  };
}


// ============================================================
// Multi-Difficulty AI (Easy / Medium / Hard)
// ============================================================

const AI_PROFILES = {
  easy: {
    allowOrphans: false,
    useUkeire: false,
    planWeight: 0,
    defenseMultiplier: 0,
    faanPotentialWeight: 0,
    protectConcealed: false,
    dangerAwareClaim: false,
  },
  medium: {
    allowOrphans: false,
    useUkeire: true,
    planWeight: 0.55,
    defenseMultiplier: 0.45,
    faanPotentialWeight: 1.0,
    protectConcealed: false,
    dangerAwareClaim: false,
  },
  hard: {
    allowOrphans: true,
    useUkeire: true,
    planWeight: 1.0,
    defenseMultiplier: 1.3,
    faanPotentialWeight: 2.5,
    protectConcealed: true,
    dangerAwareClaim: true,
  },
};

/**
 * HK Mahjong AI supporting three difficulty levels ('easy', 'medium', 'hard').
 * Uses only `getPlayerView` and `legal` actions (no wall or opponent hand peeking,
 * fully deterministic).
 *
 * @param {ReturnType<typeof getPlayerView>} view
 * @param {{type:string, tile?:string, tiles?:string[]}[]} legal
 * @param {'easy'|'medium'|'hard'} [difficulty]
 */
export function chooseAction(view, legal, difficulty = view.difficulty || 'hard') {
  const level = AI_PROFILES[difficulty] ? difficulty : 'hard';
  const profile = AI_PROFILES[level];
  const pick = (type) => legal.find((a) => a.type === type);

  // 1. Always take a legal win
  const win = pick('selfWin') || pick('win');
  if (win) return win;

  if (level === 'easy') {
    return chooseActionEasy(view, legal);
  }

  const unseen = getUnseenCounts(view);
  const mySeatWind = seatWind(view.seat, view.dealer);
  const plan = chooseHandPlan(view, mySeatWind, profile.allowOrphans);

  // 2. Claim evaluation (Kong / Pung / Chow). Rob windows only offer win or pass.
  if (view.phase === 'claim') {
    if (view.claim.kind !== 'discard') return pick('pass') || legal[0];
    return decideClaim(view, legal, unseen, plan, mySeatWind, profile);
  }

  // 3. Declare a concealed or added kong when it does not slow the hand down
  const kong = decideKong(view, legal, plan, profile);
  if (kong) return kong;

  // 4. Discard evaluation
  const discards = legal.filter((a) => a.type === 'discard');
  if (discards.length <= 1) return discards[0] || legal[0];

  return decideDiscard(view, discards, unseen, plan, mySeatWind, profile);
}

/**
 * Easy AI: plays loosely without defense or faan planning. Claims pungs/chows
 * whenever they don't worsen shanten, and picks discards by raw shanten with
 * occasional deterministic imperfections early in the hand.
 */
function chooseActionEasy(view, legal) {
  const pass = legal.find((a) => a.type === 'pass') || legal[0];
  const myMelds = view.melds[view.seat];

  if (view.phase === 'claim') {
    if (view.claim.kind !== 'discard') return pass;
    const tile = view.claim.tile;
    const currentShanten = calculateShanten(view.myHand, myMelds.length, false);
    const kongAction = legal.find((a) => a.type === 'kong');
    if (kongAction) {
      const afterKong = removeTiles(view.myHand, [tile, tile, tile]);
      if (calculateShanten(afterKong, myMelds.length + 1, false) <= currentShanten) {
        return kongAction;
      }
    }
    for (const action of legal) {
      if (action.type !== 'pung' && action.type !== 'chow') continue;
      const used = action.type === 'pung' ? [tile, tile] : action.tiles;
      const remaining = removeTiles(view.myHand, used);
      const bestNext = Math.min(
        ...[...new Set(remaining)].map((d) =>
          calculateShanten(removeTiles(remaining, [d]), myMelds.length + 1, false)),
      );
      if (bestNext <= currentShanten) return action;
    }
    return pass;
  }

  const kong = legal.find((a) => a.type === 'concealedKong' || a.type === 'addKong');
  if (kong) {
    const removed = kong.type === 'concealedKong'
      ? [kong.tile, kong.tile, kong.tile, kong.tile]
      : [kong.tile];
    const nextMelds = myMelds.length + (kong.type === 'concealedKong' ? 1 : 0);
    const currentBest = Math.min(
      ...[...new Set(view.myHand)].map((t) =>
        calculateShanten(removeTiles(view.myHand, [t]), myMelds.length, false)),
    );
    if (calculateShanten(removeTiles(view.myHand, removed), nextMelds, false) <= currentBest) {
      return kong;
    }
  }

  const discards = legal.filter((a) => a.type === 'discard');
  if (discards.length <= 1) return discards[0] || legal[0];

  const scored = discards.map((action) => {
    const after = removeTiles(view.myHand, [action.tile]);
    const shanten = calculateShanten(after, myMelds.length, false);
    const copies = view.myHand.filter((t) => t === action.tile).length;
    // Prefer shedding isolated honors/terminals slightly, otherwise keep simple
    let tie = 0;
    if (copies === 1 && isHonor(action.tile)) tie += 3;
    else if (copies === 1 && isTerminal(action.tile)) tie += 2;
    else if (copies >= 2) tie -= 4;
    return { action, shanten, tie };
  });

  scored.sort((a, b) => (a.shanten - b.shanten) || (b.tie - a.tie));
  const bestShanten = scored[0].shanten;

  // Deterministic casual imperfection: when still far from tenpai, sometimes pick
  // a slightly suboptimal equal-or-near-shanten discard.
  const pool = bestShanten >= 2
    ? scored.filter((x) => x.shanten <= bestShanten + 1).slice(0, 3)
    : scored.filter((x) => x.shanten === bestShanten);
  const pickIdx = (view.wallRemaining + view.seat * 3 + view.discards[view.seat].length) % pool.length;
  return pool[pickIdx].action;
}

// ------------------------------------------------------------
// Visibility & Value Helpers
// ------------------------------------------------------------

/** Count how many copies of each tile kind remain unseen to this seat. */
function getUnseenCounts(view) {
  const unseen = {};
  for (const k of KINDS) unseen[k] = 4;

  const markSeen = (t) => {
    if (unseen[t] !== undefined) unseen[t] = Math.max(0, unseen[t] - 1);
  };

  for (const t of view.myHand) markSeen(t);
  for (const seatMelds of view.melds) {
    for (const m of seatMelds) {
      for (const t of m.tiles) markSeen(t);
    }
  }
  for (const seatDiscards of view.discards) {
    for (const t of seatDiscards) markSeen(t);
  }
  return unseen;
}

/** Faan value of a pung of `tile` for this player (0, 1, or 2). */
function honorPungFaan(tile, mySeatWind, prevailingWind) {
  if (isDragon(tile)) return 1;
  let f = 0;
  if (tile === mySeatWind) f += 1;
  if (tile === prevailingWind) f += 1;
  return f;
}

/** Guaranteed faan from flowers currently held (own flower follows seat wind). */
function flowerFaan(flowers, mySeatWind) {
  let f = 0;
  const seatNum = WINDS.indexOf(mySeatWind) + 1;
  const own = [`f${seatNum}`, `f${seatNum + 4}`];
  for (const fl of flowers) if (own.includes(fl)) f += 1;
  if (['f1', 'f2', 'f3', 'f4'].every((fl) => flowers.includes(fl))) f += 2;
  if (['f5', 'f6', 'f7', 'f8'].every((fl) => flowers.includes(fl))) f += 2;
  if (flowers.length === 0) f += 1; // No flowers is 1 faan (lost if we draw one later, but good baseline)
  return f;
}

// ------------------------------------------------------------
// Hand Faan Strategy Planner
// ------------------------------------------------------------

/**
 * Pick a high-level scoring archetype so the AI doesn't open its hand
 * into an unwinnable < minFaan hand.
 *
 * Archetypes:
 *  - 'flush': Mixed One Suit (3 faan) or Pure One Suit (7 faan)
 *  - 'allPungs': All Pungs (3 faan)
 *  - 'orphans': Thirteen Orphans (13 faan)
 *  - 'standard': Chows/Pungs + Value Honors / Flowers / Concealed
 */
function chooseHandPlan(view, mySeatWind, allowOrphans = true) {
  const myMelds = view.melds[view.seat];
  const allTiles = [...view.myHand, ...myMelds.flatMap((m) => m.tiles)];
  const counts = countTiles(allTiles);
  const exposed = myMelds.some((m) => !m.concealed);

  // Thirteen Orphans check (concealed only, 9+ distinct orphans)
  if (allowOrphans && !exposed && myMelds.length === 0) {
    const distinctOrphans = ORPHANS.filter((k) => (counts[k] || 0) >= 1).length;
    if (distinctOrphans >= 9) {
      return { type: 'orphans', targetSuit: null, canOpenSafely: false };
    }
  }

  // Suit distribution for Flush (Mixed One Suit = 3 faan, Pure = 7 faan)
  const meldedSuits = new Set(
    myMelds.flatMap((m) => m.tiles).filter(isNumbered).map(suitOf),
  );
  const honorsCount = allTiles.filter(isHonor).length;

  let bestSuit = null;
  let bestSuitCount = 0;
  for (const s of SUITS) {
    if (meldedSuits.size > 0 && !meldedSuits.has(s)) continue;
    const c = allTiles.filter((t) => suitOf(t) === s).length;
    if (c > bestSuitCount) {
      bestSuitCount = c;
      bestSuit = s;
    }
  }

  // Commit to flush if only <=1 melded suit and 9+ tiles already fit (suit + honors)
  if (bestSuit && meldedSuits.size <= 1 && bestSuitCount + honorsCount >= 10 && bestSuitCount >= 6) {
    return { type: 'flush', targetSuit: bestSuit, canOpenSafely: view.minFaan <= 3 };
  }

  // Check All Pungs (3 faan): no chows in melds, and 4+ pairs/trips in hand+melds
  const hasChowMeld = myMelds.some((m) => m.type === 'chow');
  const pairOrBetter = KINDS.filter((k) => (counts[k] || 0) >= 2).length;
  const tripsOrBetter = KINDS.filter((k) => (counts[k] || 0) >= 3).length;
  if (!hasChowMeld && (pairOrBetter >= 5 || (pairOrBetter >= 4 && tripsOrBetter >= 2))) {
    return { type: 'allPungs', targetSuit: bestSuit, canOpenSafely: view.minFaan <= 3 };
  }

  // Estimate guaranteed faan if we open our hand right now
  let guaranteedFaan = flowerFaan(view.flowers[view.seat], mySeatWind);
  for (const m of myMelds) {
    if (m.type !== 'chow') {
      guaranteedFaan += honorPungFaan(m.tiles[0], mySeatWind, view.prevailingWind);
    }
  }
  for (const k of KINDS) {
    if ((view.myHand.filter((t) => t === k).length) >= 3) {
      guaranteedFaan += honorPungFaan(k, mySeatWind, view.prevailingWind);
    }
  }

  return {
    type: 'standard',
    targetSuit: bestSuit,
    guaranteedFaan,
    canOpenSafely: guaranteedFaan >= view.minFaan,
  };
}

// ------------------------------------------------------------
// Shanten Calculator (Exact DFS for 4 sets + 1 pair & Orphans)
// ------------------------------------------------------------

/**
 * Calculate minimum shanten for `concealed` tiles given `meldCount` existing melds.
 * Returns -1 for a complete hand, 0 for tenpai (1 tile away), 1 for iishanten, etc.
 */
function calculateShanten(concealed, meldCount, allowOrphans = false) {
  const counts = new Array(34).fill(0);
  for (const t of concealed) {
    const idx = KINDS.indexOf(t);
    if (idx !== -1) counts[idx] += 1;
  }

  const needMelds = 4 - meldCount;
  let best = standardShanten(counts, needMelds);

  if (allowOrphans && meldCount === 0) {
    best = Math.min(best, orphansShanten(concealed));
  }
  return best;
}

function orphansShanten(concealed) {
  const counts = countTiles(concealed);
  let unique = 0;
  let hasPair = false;
  for (const k of ORPHANS) {
    if ((counts[k] || 0) >= 1) unique += 1;
    if ((counts[k] || 0) >= 2) hasPair = true;
  }
  return 13 - unique - (hasPair ? 1 : 0);
}

function standardShanten(counts, needMelds) {
  let minShanten = 8;

  function dfs(idx, melds, taatsu, pairs) {
    // Prune if even converting every remaining tile optimally cannot beat minShanten
    const usableTaatsu = Math.min(taatsu, needMelds - melds);
    const current = 2 * (needMelds - melds) - usableTaatsu - (pairs > 0 ? 1 : 0);
    if (current < minShanten) minShanten = current;
    if (minShanten <= -1) return;

    // Advance to next non-empty kind
    while (idx < 34 && counts[idx] === 0) idx += 1;
    if (idx >= 34) return;

    const c = counts[idx];
    const isNum = idx < 27;
    const rank = isNum ? (idx % 9) + 1 : 0;

    // 1. Try Pung (complete meld)
    if (c >= 3 && melds < needMelds) {
      counts[idx] -= 3;
      dfs(idx, melds + 1, taatsu, pairs);
      counts[idx] += 3;
    }

    // 2. Try Chow (complete meld)
    if (isNum && rank <= 7 && melds < needMelds && counts[idx + 1] > 0 && counts[idx + 2] > 0) {
      counts[idx] -= 1;
      counts[idx + 1] -= 1;
      counts[idx + 2] -= 1;
      dfs(idx, melds + 1, taatsu, pairs);
      counts[idx] += 1;
      counts[idx + 1] += 1;
      counts[idx + 2] += 1;
    }

    // 3. Try Pair (head or taatsu)
    if (c >= 2) {
      counts[idx] -= 2;
      if (pairs === 0) {
        dfs(idx, melds, taatsu, 1);
      } else if (melds + taatsu < needMelds) {
        dfs(idx, melds, taatsu + 1, pairs);
      }
      counts[idx] += 2;
    }

    // 4. Try 2-tile sequence taatsu (adjacent e.g. 2-3, or gutshot e.g. 2-4)
    if (isNum && melds + taatsu < needMelds) {
      if (rank <= 8 && counts[idx + 1] > 0) {
        counts[idx] -= 1;
        counts[idx + 1] -= 1;
        dfs(idx, melds, taatsu + 1, pairs);
        counts[idx] += 1;
        counts[idx + 1] += 1;
      }
      if (rank <= 7 && counts[idx + 2] > 0) {
        counts[idx] -= 1;
        counts[idx + 2] -= 1;
        dfs(idx, melds, taatsu + 1, pairs);
        counts[idx] += 1;
        counts[idx + 2] += 1;
      }
    }

    // 5. Treat one copy of `idx` as isolated and move on
    const saved = counts[idx];
    counts[idx] = 0;
    dfs(idx + 1, melds, taatsu, pairs);
    counts[idx] = saved;
  }

  dfs(0, 0, 0, 0);
  return minShanten;
}

// ------------------------------------------------------------
// Ukeire (Tile Acceptance) & Tenpai Faan Check
// ------------------------------------------------------------

/**
 * Evaluate a 13-tile (or 3n+1) waiting hand after discarding a tile.
 * Returns { shanten, ukeire, validWinTiles } where:
 *  - ukeire: total unseen tiles that reduce shanten
 *  - validWinTiles: if shanten === 0, unseen tiles that actually meet minFaan
 */
function evaluatePostDiscard(hand13, meldList, view, unseen, allowOrphans) {
  const meldCount = meldList.length;
  const shanten = calculateShanten(hand13, meldCount, allowOrphans);

  let ukeire = 0;
  let validWinTiles = 0;
  let totalFaanPotential = 0;

  for (const k of KINDS) {
    const left = unseen[k] || 0;
    if (left === 0) continue;

    const nextHand = [...hand13, k];
    const nextShanten = calculateShanten(nextHand, meldCount, allowOrphans);

    if (nextShanten < shanten) {
      ukeire += left;

      // If this puts us at a complete hand (-1), check if it actually scores >= minFaan!
      if (shanten === 0) {
        const ctxSelf = {
          seat: view.seat,
          selfDrawn: true,
          seatWind: seatWind(view.seat, view.dealer),
          prevailingWind: view.prevailingWind,
          flowers: view.flowers[view.seat],
        };
        const ctxDisc = { ...ctxSelf, selfDrawn: false, winningTile: k };
        const winSelf = scoreWin({ concealed: nextHand, melds: meldList }, ctxSelf);
        const winDisc = scoreWin({ concealed: nextHand, melds: meldList }, ctxDisc);

        const discOk = winDisc && winDisc.faan >= view.minFaan;
        const selfOk = winSelf && winSelf.faan >= view.minFaan;

        if (discOk) {
          validWinTiles += left;
          totalFaanPotential += left * pointsForFaan(winDisc.faan);
        } else if (selfOk) {
          // Self-draw only (e.g. needs concealedSelfDrawn 3 faan): discount acceptance
          validWinTiles += left * 0.35;
          totalFaanPotential += left * 0.35 * pointsForFaan(winSelf.faan);
        }
      }
    }
  }

  return { shanten, ukeire, validWinTiles, totalFaanPotential };
}

// ------------------------------------------------------------
// Claim Decision (Pung / Chow)
// ------------------------------------------------------------

/**
 * Concealed / added kong on our own turn. A kong costs nothing when the tiles are
 * not needed elsewhere (shanten does not rise) and earns a free replacement draw.
 * Added kongs are skipped when an opponent looks close to winning (robbing risk).
 */
function decideKong(view, legal, plan, profile = AI_PROFILES.hard) {
  if (plan.type === 'orphans') return null;
  if (!legal.some((a) => a.type === 'concealedKong' || a.type === 'addKong')) return null;
  const myMelds = view.melds[view.seat];
  if (calculateShanten(view.myHand, myMelds.length, false) < 0) return null; // complete but below minimum
  // A kong is like discarding its tiles and then drawing for free, so compare with the best discard.
  const bestDiscard = Math.min(
    ...[...new Set(view.myHand)].map((t) => calculateShanten(removeTiles(view.myHand, [t]), myMelds.length, false)),
  );
  const threat = assessTableThreat(view) * profile.defenseMultiplier;

  for (const action of legal) {
    if (action.type === 'concealedKong') {
      const after = removeTiles(view.myHand, [action.tile, action.tile, action.tile, action.tile]);
      if (calculateShanten(after, myMelds.length + 1, false) <= bestDiscard) return action;
    } else if (action.type === 'addKong') {
      if (threat >= 2.0) continue;
      const after = removeTiles(view.myHand, [action.tile]);
      if (calculateShanten(after, myMelds.length, false) <= bestDiscard) return action;
    }
  }
  return null;
}

/**
 * Exposed kong on a discard. Holding three already counts as a set, so the kong
 * only adds a replacement draw; take it unless it would open a concealed hand
 * that the plan does not want opened.
 */
function shouldClaimKong(view, tile, plan, mySeatWind) {
  if (plan.type === 'orphans') return false;
  const myMelds = view.melds[view.seat];
  const alreadyOpen = myMelds.some((m) => !m.concealed);
  const current = calculateShanten(view.myHand, myMelds.length, false);
  const after = removeTiles(view.myHand, [tile, tile, tile]);
  if (calculateShanten(after, myMelds.length + 1, false) > current) return false;
  if (alreadyOpen) return true;
  return isClaimAlignedWithPlan({ type: 'pung' }, tile, view, plan, mySeatWind);
}

function decideClaim(view, legal, unseen, plan, mySeatWind, profile = AI_PROFILES.hard) {
  const pass = legal.find((a) => a.type === 'pass') || legal[0];
  if (plan.type === 'orphans') return pass;

  const tile = view.claim.tile;
  const kongAction = legal.find((a) => a.type === 'kong');
  if (kongAction && shouldClaimKong(view, tile, plan, mySeatWind)) return kongAction;

  const myMelds = view.melds[view.seat];
  const alreadyOpen = myMelds.some((m) => !m.concealed);
  const currentShanten = calculateShanten(view.myHand, myMelds.length, false);
  const threatLevel = assessTableThreat(view) * profile.defenseMultiplier;

  let bestAction = pass;
  let bestScore = -Infinity;

  for (const action of legal) {
    if (action.type !== 'pung' && action.type !== 'chow') continue;

    // Filter out claims that break our scoring plan or lock us below minFaan
    if (!isClaimAlignedWithPlan(action, tile, view, plan, mySeatWind)) continue;

    const isValuePung =
      action.type === 'pung' && honorPungFaan(tile, mySeatWind, view.prevailingWind) > 0;

    // Hard AI protects concealed self-draw value (3 faan) when already close to tenpai
    if (profile.protectConcealed && !alreadyOpen && currentShanten <= 1 && !isValuePung && plan.type === 'standard') {
      if ((plan.guaranteedFaan || 0) < view.minFaan) continue;
    }

    const usedFromHand = action.type === 'pung' ? [tile, tile] : action.tiles;
    const remaining = removeTiles(view.myHand, usedFromHand);
    const newMeld = {
      type: action.type,
      tiles: action.type === 'pung' ? [tile, tile, tile] : sortTiles([...action.tiles, tile]),
      concealed: false,
    };
    const nextMelds = [...myMelds, newMeld];

    // After claiming, we must discard 1 tile from `remaining`. Check best resulting state.
    const uniqueDiscards = [...new Set(remaining)];
    for (const d of uniqueDiscards) {
      const afterDiscard = removeTiles(remaining, [d]);
      const nextShanten = calculateShanten(afterDiscard, nextMelds.length, false);

      // Must strictly improve shanten (exception: value honor pung at shanten <= 2 when minFaan needs it)
      if (nextShanten >= currentShanten && !(isValuePung && nextShanten === currentShanten && currentShanten <= 2)) {
        continue;
      }

      // Hard AI avoids claiming if every follow-up discard is dangerously hot while still slow
      if (profile.dangerAwareClaim && nextShanten >= 2 && threatLevel >= 1.5) {
        const dDanger = estimateTileDanger(d, view, unseen);
        if (dDanger >= 60) continue;
      }

      const evalRes = evaluatePostDiscard(afterDiscard, nextMelds, view, unseen, false);
      if (evalRes.shanten === 0 && evalRes.validWinTiles === 0) continue;

      const score =
        (currentShanten - evalRes.shanten) * 100 +
        evalRes.ukeire * 3 +
        (isValuePung ? 25 : 0);

      if (score > bestScore) {
        bestScore = score;
        bestAction = action;
      }
    }
  }

  return bestAction;
}

function isClaimAlignedWithPlan(action, tile, view, plan, mySeatWind) {
  const alreadyOpen = view.melds[view.seat].some((m) => !m.concealed);

  if (plan.type === 'flush') {
    const okTile = isHonor(tile) || suitOf(tile) === plan.targetSuit;
    return okTile && view.minFaan <= 7;
  }

  if (plan.type === 'allPungs') {
    return action.type === 'pung';
  }

  // Standard plan: don't open the hand unless this meld (or existing faan) reaches minFaan!
  const gainFaan =
    action.type === 'pung' ? honorPungFaan(tile, mySeatWind, view.prevailingWind) : 0;

  // Check if claiming a chow could give Common Hand (1 faan): all melds must be chows
  const allChowsSoFar = view.melds[view.seat].every((m) => m.type === 'chow');
  const commonHandBonus = action.type === 'chow' && allChowsSoFar ? 1 : 0;

  const projectedFaan = (plan.guaranteedFaan || 0) + gainFaan + commonHandBonus;

  if (projectedFaan >= view.minFaan) return true;
  if (alreadyOpen && gainFaan > 0) return true;

  return false;
}

// ------------------------------------------------------------
// Discard Decision + Opponent Defense
// ------------------------------------------------------------

function decideDiscard(view, discards, unseen, plan, mySeatWind, profile = AI_PROFILES.hard) {
  const myMelds = view.melds[view.seat];
  const allowOrphans = plan.type === 'orphans';
  const threatLevel = assessTableThreat(view) * profile.defenseMultiplier;

  let bestAction = discards[0];
  let bestScore = -Infinity;

  for (const action of discards) {
    const tile = action.tile;
    const after = removeTiles(view.myHand, [tile]);
    const evalRes = evaluatePostDiscard(after, myMelds, view, unseen, allowOrphans);

    // Base score: prioritize lowest shanten, then highest ukeire
    let score = -evalRes.shanten * 1000 + evalRes.ukeire * 12;

    // Tenpai bonus: heavily reward waits that actually meet minFaan, penalize dead/0-faan tenpai
    if (evalRes.shanten === 0) {
      if (evalRes.validWinTiles > 0) {
        score += 500
          + evalRes.validWinTiles * 40
          + Math.min(360, evalRes.totalFaanPotential * profile.faanPotentialWeight);
      } else {
        score -= 600; // Avoid locking into a tenpai that cannot legally win!
      }
    }

    // Plan alignment bonus (nudge toward Flush / All Pungs / Value Honors)
    score += planAlignmentBonus(after, tile, view, plan, unseen, mySeatWind) * profile.planWeight;

    // Defensive penalty against dangerous opponents
    if (threatLevel > 0) {
      const danger = estimateTileDanger(tile, view, unseen);
      // Defend harder when opponents are dangerous and our hand is slow (shanten >= 2)
      const defenseWeight =
        evalRes.shanten <= 0 && evalRes.validWinTiles > 0
          ? 0.25 // Push when we have a real winning wait!
          : evalRes.shanten === 1
            ? 0.8
            : 1.8;

      score -= danger * threatLevel * defenseWeight;
    }

    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  }

  return bestAction;
}

function planAlignmentBonus(handAfter, discardedTile, view, plan, unseen, mySeatWind) {
  let bonus = 0;

  if (plan.type === 'flush' && plan.targetSuit) {
    // Reward shedding off-suit numbered tiles first, then dead honors
    if (isNumbered(discardedTile) && suitOf(discardedTile) !== plan.targetSuit) {
      bonus += 180;
    } else if (suitOf(discardedTile) === plan.targetSuit) {
      bonus -= 120;
    }
  } else if (plan.type === 'allPungs') {
    const copies = view.myHand.filter((t) => t === discardedTile).length;
    if (copies === 1) bonus += 60;
    if (copies >= 2) bonus -= 140;
  } else if (plan.type === 'orphans') {
    if (!ORPHANS.includes(discardedTile)) bonus += 250;
  }

  // Value honor retention: keep pairs or live singles of Dragons / Seat / Prevailing winds
  const hFaan = honorPungFaan(discardedTile, mySeatWind, view.prevailingWind);
  if (hFaan > 0) {
    const inHand = view.myHand.filter((t) => t === discardedTile).length;
    const left = unseen[discardedTile] || 0;
    if (inHand >= 2 && left >= 1) bonus -= 90 * hFaan;
    else if (inHand === 1 && left >= 2) bonus -= 18 * hFaan;
  } else if (isHonor(discardedTile)) {
    // Guest wind with 1 copy is great to discard early before opponents pair it
    const inHand = view.myHand.filter((t) => t === discardedTile).length;
    if (inHand === 1) bonus += 15;
  }

  // Slight preference for middle tiles (3..7) over isolated terminals in standard hands
  if (plan.type === 'standard' && isNumbered(discardedTile)) {
    const r = rankOf(discardedTile);
    if (r === 1 || r === 9) bonus += 6;
    else if (r === 2 || r === 8) bonus += 3;
  }

  return bonus;
}

// ------------------------------------------------------------
// Danger & Threat Estimation
// ------------------------------------------------------------

/** Overall urgency of defending (0 = calm early game, up to ~3.5 = late wall / 3-meld opponent). */
function assessTableThreat(view) {
  let threat = 0;
  if (view.wallRemaining < 36) threat += 0.7;
  if (view.wallRemaining < 18) threat += 1.0;

  for (let s = 0; s < 4; s += 1) {
    if (s === view.seat) continue;
    const mCount = view.melds[s].length;
    if (mCount === 2) threat = Math.max(threat, 1.0);
    if (mCount === 3) threat = Math.max(threat, 2.2);
    if (mCount >= 4) threat = Math.max(threat, 3.2);
  }
  return threat;
}

/** Estimate deal-in / pung danger of discarding `tile` (0 = 100% safe, ~100 = high danger). */
function estimateTileDanger(tile, view, unseen) {
  // If just discarded or all other copies are visible and nobody claimed, very safe
  if (view.lastDiscard && view.lastDiscard.tile === tile) return 0;

  let maxSeatDanger = 0;
  for (let s = 0; s < 4; s += 1) {
    if (s === view.seat) continue;

    // Genbutsu: opponent already discarded this exact tile -> unlikely they want it to win
    if (view.discards[s].includes(tile)) continue;

    const oppMelds = view.melds[s];
    let d = 15;

    // Detect opponent flush threat (2+ melds in a single suit + honors, no other suits)
    if (oppMelds.length >= 2) {
      const oppSuits = new Set(oppMelds.flatMap((m) => m.tiles).filter(isNumbered).map(suitOf));
      if (oppSuits.size === 1) {
        const flushSuit = [...oppSuits][0];
        if (suitOf(tile) === flushSuit) d += 45 * (oppMelds.length - 1);
        if (isHonor(tile) && (unseen[tile] || 0) >= 2) d += 30;
      }
    }

    // Dragon / Big Three Dragons threat
    if (isDragon(tile)) {
      const dragonMelds = oppMelds.filter((m) => isDragon(m.tiles[0])).length;
      const left = unseen[tile] || 0;
      if (dragonMelds >= 1 && left >= 1) d += 40 * dragonMelds;
      else if (left >= 2) d += 18;
      else if (left === 0) d = 2; // Dead dragon is very safe!
    } else if (isWind(tile)) {
      const left = unseen[tile] || 0;
      if (left === 0) d = 2;
      else if (tile === seatWind(s, view.dealer) || tile === view.prevailingWind) d += 14;
    } else if (isNumbered(tile)) {
      const r = rankOf(tile);
      const suit = suitOf(tile);
      // Central tiles (4, 5, 6) deal into two-sided waits far more often than terminals (1, 9)
      if (r >= 4 && r <= 6) d += 18;
      else if (r === 3 || r === 7) d += 12;
      else if (r === 2 || r === 8) d += 6;

      // Suji safety reduction: e.g., if opponent discarded 4, then 1 and 7 are safer against 2-3 / 5-6 waits
      const oppDisc = view.discards[s];
      if (r === 1 && oppDisc.includes(`${suit}4`)) d *= 0.5;
      if (r === 9 && oppDisc.includes(`${suit}6`)) d *= 0.5;
      if (r === 2 && oppDisc.includes(`${suit}5`)) d *= 0.55;
      if (r === 8 && oppDisc.includes(`${suit}5`)) d *= 0.55;
      if (r >= 4 && r <= 6 && oppDisc.includes(`${suit}${r - 3}`) && oppDisc.includes(`${suit}${r + 3}`)) {
        d *= 0.55;
      }
    }

    if (oppMelds.length >= 3) d *= 1.5;
    maxSeatDanger = Math.max(maxSeatDanger, d);
  }

  return maxSeatDanger;
}

/** Return a copy of `tiles` removing one instance of each item in `toRemove`. */
function removeTiles(tiles, toRemove) {
  const copy = [...tiles];
  for (const t of toRemove) {
    const idx = copy.indexOf(t);
    if (idx !== -1) copy.splice(idx, 1);
  }
  return copy;
}
