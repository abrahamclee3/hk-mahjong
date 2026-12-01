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

/** `available: false` marks hands that need kongs, which v1 does not yet play. */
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
  { id: 'mixedTerminals', name: 'Mixed terminals', category: 'Basic', faan: 7,
    description: 'Every set and the pair contains a terminal (1 or 9) or an honor.',
    example: '1 Char x3, 9 Dot x3, 7-8-9 Bam, East x3, Red Red' },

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
    description: 'Four concealed pungs. Scores the 13 faan limit.',
    example: 'Four closed pungs and a pair' },

  { id: 'lastTileDraw', name: 'Last tile from the wall', category: 'Situational', faan: 1,
    description: 'Self-draw on the last tile of the wall.',
    example: 'Win by drawing the final wall tile' },
  { id: 'lastDiscard', name: 'Last discard', category: 'Situational', faan: 1,
    description: 'Win on the final discard of the hand.',
    example: 'Win on the last tile discarded before the wall runs out' },
  { id: 'robbingKong', name: 'Robbing the kong', category: 'Situational', faan: 1, available: false,
    description: 'Win on a tile another player adds to a pung to form a kong.',
    example: 'Opponent adds a tile to an exposed pung; you win on it' },
  { id: 'kongReplacement', name: 'Kong replacement', category: 'Situational', faan: 1, available: false,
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
  { id: 'eighteenArhats', name: 'Eighteen arhats', category: 'Limit', faan: 13, limit: true, available: false,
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

  // Sets structure
  if (chows.length === 4) add('commonHand');
  if (pungs.length === 4) add('allPungs');

  // Suits
  const suits = new Set(tiles.filter(isNumbered).map((t) => suitOf(t)));
  if (suits.size === 1) add(tiles.some(isHonor) ? 'mixedOneSuit' : 'pureOneSuit');

  // Terminals and honors in every set and the pair
  if (sets.every((s) => s.tiles.some(isTerminalOrHonor)) && isTerminalOrHonor(d.pair)) {
    add('mixedTerminals');
  }

  // Concealment
  const concealedPungs = pungs.filter((s) => s.concealed).length;
  if (concealedPungs === 4) add('fourConcealedPungs');
  else if (concealedPungs === 3) add('threeConcealedPungs');

  if (ctx.selfDrawn) add(exposed ? 'selfDrawn' : 'concealedSelfDrawn');
  else if (!exposed) add('concealedHand');

  // Situational
  if (ctx.lastTile) add('lastTileDraw');
  if (ctx.lastDiscard) add('lastDiscard');
  if (ctx.robbingKong) add('robbingKong');
  if (ctx.kongReplacement) add('kongReplacement');

  // Flowers
  const flowers = ctx.flowers || [];
  const own = [`f${ctx.seat + 1}`, `f${ctx.seat + 5}`];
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
 *   claim: { tile, discarder, pending: seats yet to respond, responses: {seat: action} } | null
 *   justDrew: true when the turn player may declare a self-draw win
 * Seats are 0..3. Seat 0 is the human in the UI.
 */

const clone = (value) => JSON.parse(JSON.stringify(value));
const SEATS = [0, 1, 2, 3];

/**
 * @param {{seed?:number, minFaan?:number, dealer?:number, prevailingWind?:string, scores?:number[]}} [options]
 */
export function createGame({
  seed = 1,
  minFaan = 3,
  dealer = 0,
  prevailingWind = 'we',
  scores = [0, 0, 0, 0],
} = {}) {
  if (!Number.isInteger(minFaan) || minFaan < 0 || minFaan > MAX_FAAN) {
    throw new RangeError(`minFaan must be an integer from 0 to ${MAX_FAAN}`);
  }
  const s = {
    seed,
    minFaan,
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
    claim: null,
    lastDiscard: null,
    totalDiscards: 0,
    lastDrawWasLast: false,
    discardWasLast: false,
    result: null,
  };
  for (let i = 0; i < 13; i += 1) {
    for (const seat of SEATS) s.hands[seat].push(s.wall.shift());
  }
  s.hands[dealer].push(s.wall.shift());
  for (const seat of SEATS) replaceFlowers(s, seat);
  return s;
}

/** Move flowers out of a hand and replace each from the end of the wall. */
function replaceFlowers(s, seat) {
  let idx;
  while ((idx = s.hands[seat].findIndex((t) => t[0] === 'f')) !== -1) {
    const [flower] = s.hands[seat].splice(idx, 1);
    s.flowers[seat].push(flower);
    if (s.wall.length === 0) break;
    s.hands[seat].push(s.wall.pop());
  }
}

/** Draw from the front of the wall. Returns false when the wall is empty. */
function drawTile(s, seat) {
  if (s.wall.length === 0) return false;
  s.hands[seat].push(s.wall.shift());
  replaceFlowers(s, seat);
  s.lastDrawWasLast = s.wall.length === 0;
  return true;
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

function buildCtx(s, seat, selfDrawn) {
  return {
    seat,
    selfDrawn,
    seatWind: seatWind(seat, s.dealer),
    prevailingWind: s.prevailingWind,
    flowers: s.flowers[seat],
    lastTile: selfDrawn && s.lastDrawWasLast,
    lastDiscard: !selfDrawn && s.discardWasLast,
    heavenly: selfDrawn && seat === s.dealer && s.totalDiscards === 0,
    earthly: !selfDrawn && seat !== s.dealer && s.totalDiscards === 1,
  };
}

/** Winning result if concealed tiles win and meet the minimum; otherwise null. */
function winFor(s, seat, concealed, selfDrawn) {
  const result = scoreWin({ concealed, melds: s.melds[seat] }, buildCtx(s, seat, selfDrawn));
  return result && result.faan >= s.minFaan ? result : null;
}

/**
 * Score a potential win without changing state. Used by the UI for
 * "below minimum" feedback. Returns null when the hand is not a win at all.
 */
export function previewWin(state, seat, { tile = null, selfDrawn = false } = {}) {
  const concealed = selfDrawn ? state.hands[seat] : [...state.hands[seat], tile];
  const result = scoreWin({ concealed, melds: state.melds[seat] }, buildCtx(state, seat, selfDrawn));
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

/** Legal actions for a seat in the current state. */
export function getLegalActions(state, seat) {
  if (state.phase === 'discard' && state.turn === seat) {
    const actions = [...new Set(state.hands[seat])].map((tile) => ({ type: 'discard', tile }));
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

function claimActions(s, seat) {
  const tile = s.claim.tile;
  const hand = s.hands[seat];
  const canMeld = s.melds[seat].length < 4;
  const actions = [];
  if (winFor(s, seat, [...hand, tile], false)) actions.push({ type: 'win' });
  if (canMeld && hand.filter((t) => t === tile).length >= 2) actions.push({ type: 'pung' });
  if (canMeld && seat === nextSeat(s.claim.discarder)) {
    for (const tiles of chowOptions(hand, tile)) actions.push({ type: 'chow', tiles });
  }
  actions.push({ type: 'pass' });
  return actions;
}

function sameAction(a, b) {
  if (a.type !== b.type) return false;
  if (a.type === 'discard') return a.tile === b.tile;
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

function discard(s, seat, tile) {
  const hand = s.hands[seat];
  hand.splice(hand.indexOf(tile), 1);
  s.discards[seat].push(tile);
  s.totalDiscards += 1;
  s.lastDiscard = { tile, seat };
  s.discardWasLast = s.wall.length === 0;
  s.justDrew = false;
  s.phase = 'claim';
  s.claim = {
    tile,
    discarder: seat,
    pending: [1, 2, 3].map((offset) => (seat + offset) % 4),
    responses: {},
  };
}

/** Resolve all claims for a discard. Priority: win > pung > chow. */
function resolveClaims(s) {
  const { tile, discarder, responses } = s.claim;
  const order = [1, 2, 3].map((offset) => (discarder + offset) % 4);

  const winner = order.find((x) => responses[x]?.type === 'win');
  if (winner !== undefined) {
    finishWin(s, winner, false, tile, discarder);
    return;
  }
  const puncher = order.find((x) => responses[x]?.type === 'pung');
  if (puncher !== undefined) {
    meld(s, puncher, 'pung', [tile, tile, tile], [tile, tile], discarder);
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
}

function finishWin(s, seat, selfDrawn, tile, discarder) {
  const winningHand = selfDrawn ? [...s.hands[seat]] : [...s.hands[seat], tile];
  const r = scoreWin({ concealed: winningHand, melds: s.melds[seat] }, buildCtx(s, seat, selfDrawn));
  const deltas = settle({ winner: seat, discarder, faan: r.faan, selfDrawn });
  s.scores = s.scores.map((value, i) => value + deltas[i]);
  s.phase = 'over';
  s.claim = null;
  s.result = {
    draw: false,
    winner: seat,
    selfDrawn,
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
    scores: [...state.scores],
    wallRemaining: state.wall.length,
    myHand: [...state.hands[seat]],
    handCounts: state.hands.map((h) => h.length),
    melds: state.melds.map((ms) => ms.map((m) => ({ ...m, tiles: [...m.tiles] }))),
    flowers: state.flowers.map((f) => [...f]),
    discards: state.discards.map((d) => [...d]),
    lastDiscard: state.lastDiscard ? { ...state.lastDiscard } : null,
    claim: state.claim
      ? {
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
// Simple AI
// ============================================================

/**
 * Simple AI. It only uses its own view and the legal action list, so it can
 * never see other players' concealed tiles.
 *
 * Priority:
 *   1. Declare any legal win.
 *   2. In a claim: pung honors only; otherwise pass.
 *   3. In discard: discard the tile that contributes least to the hand.
 *
 * @param {ReturnType<typeof getPlayerView>} view
 * @param {{type:string, tile?:string, tiles?:string[]}[]} legal
 */
export function chooseAction(view, legal) {
  const pick = (type) => legal.find((a) => a.type === type);

  const win = pick('selfWin') || pick('win');
  if (win) return win;

  if (view.phase === 'claim') {
    const pung = pick('pung');
    if (pung && isHonor(view.claim.tile)) return pung;
    return pick('pass') || legal[0];
  }

  const discards = legal.filter((a) => a.type === 'discard');
  if (discards.length === 0) return legal[0];
  return discards.reduce((best, a) =>
    keepScore(view.myHand, a.tile) < keepScore(view.myHand, best.tile) ? a : best,
  );
}

/** Higher means more useful to keep. */
function keepScore(hand, tile) {
  let score = hand.filter((t) => t === tile).length * 3;
  if (isNumbered(tile)) {
    const rank = rankOf(tile);
    const suit = tile[0];
    for (const offset of [-2, -1, 1, 2]) {
      const r = rank + offset;
      if (r >= 1 && r <= 9 && hand.includes(`${suit}${r}`)) {
        score += Math.abs(offset) === 1 ? 2 : 1;
      }
    }
  }
  return score;
}
