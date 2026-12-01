import {
  HANDS,
  MAX_FAAN,
  applyAction,
  chooseAction,
  createGame,
  getLegalActions,
  getPlayerView,
  nextHand,
  previewWin,
  seatWind,
  sortTiles,
} from './engine.js';
import { groupsEl, tileEl, tilesEl } from './tiles.js';

const HUMAN = 0;
const AI_DELAY_MS = 350;
const SEAT_NAMES = ['You', 'AI 1', 'AI 2', 'AI 3'];
const HAND_NAMES = Object.fromEntries(HANDS.map((h) => [h.id, h.name]));
const ACTION_LABELS = {
  selfWin: 'Win (self-draw)',
  win: 'Win',
  kong: 'Kong',
  concealedKong: 'Concealed kong',
  addKong: 'Add to kong',
  pung: 'Pung',
  pass: 'Pass',
};

let state = null;
const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Small labelled badge used in the status bar. */
function chip(className, label, ...content) {
  const node = el('span', `chip${className ? ` ${className}` : ''}`);
  if (label) node.append(el('span', 'chip-label', label));
  node.append(...content);
  return node;
}

/**
 * Tiles to draw for a meld. Other players' concealed kongs show the two outer
 * tiles face down, as at a real table.
 */
function meldTiles(m, owner) {
  if (m.type === 'kong' && m.concealed && owner !== HUMAN) {
    return ['back', m.tiles[1], m.tiles[2], 'back'];
  }
  return m.tiles;
}

/** Seat name followed by that seat's wind tile. */
function seatTag(seat, dealer) {
  const box = el('span', 'seat-tag');
  box.append(el('span', '', SEAT_NAMES[seat]), tileEl(seatWind(seat, dealer), { size: 'xs' }));
  return box;
}

/** Seats that must respond before the game can move on. */
function actingSeats(s) {
  if (s.phase === 'discard') return [s.turn];
  if (s.phase === 'claim') return [...s.claim.pending];
  return [];
}

function newGame() {
  const minFaan = Number($('min-faan').value);
  // Randomness lives in the UI only; the engine is deterministic given the seed.
  const seed = Math.floor(Math.random() * 2 ** 31);
  state = createGame({ seed, minFaan, dealer: 0, prevailingWind: 'we', scores: [0, 0, 0, 0] });
  step();
}

function nextRound() {
  state = nextHand(state);
  step();
}

function humanAct(action) {
  state = applyAction(state, HUMAN, action);
  step();
}

/**
 * Skip the human's claim prompt when the only option is Pass, unless the hand
 * is a winning hand below the minimum (the player should see why it can't win).
 */
function autoPassForHuman() {
  while (state.phase === 'claim' && state.claim.pending.includes(HUMAN)) {
    const legal = getLegalActions(state, HUMAN);
    const onlyPass = legal.length === 1 && legal[0].type === 'pass';
    const blockedWin = previewWin(state, HUMAN, { tile: state.claim.tile }) !== null;
    if (!onlyPass || blockedWin) break;
    state = applyAction(state, HUMAN, legal[0]);
  }
}

/** Render, then let AI seats act (one at a time) until the human must respond. */
function step() {
  autoPassForHuman();
  render();
  if (state.phase === 'over') return;
  const seats = actingSeats(state);
  if (seats.includes(HUMAN)) return;

  const current = state;
  const seat = seats[0];
  setTimeout(() => {
    if (state !== current) return; // a new game or round started meanwhile
    const action = chooseAction(getPlayerView(state, seat), getLegalActions(state, seat));
    state = applyAction(state, seat, action);
    step();
  }, AI_DELAY_MS);
}

function render() {
  const view = getPlayerView(state, HUMAN);
  renderStatus(view);
  $('next-hand').hidden = state.phase !== 'over';
  renderOpponents(view);
  renderDiscards(view);
  renderHand(view);
  renderActions();
  renderResult(view);
}

function renderStatus(v) {
  const box = $('status');
  box.replaceChildren();

  if (v.phase === 'over') {
    box.append(chip('phase', '', 'Hand over'));
  } else if (v.phase === 'claim' && v.claim.kind !== 'discard') {
    box.append(chip('phase', `${SEAT_NAMES[v.claim.discarder]} declares kong`, tileEl(v.claim.tile, { size: 'sm' })));
  } else if (v.phase === 'claim') {
    box.append(chip('phase', 'Claim on', tileEl(v.claim.tile, { size: 'sm' })));
  } else {
    box.append(chip('phase', '', v.turn === HUMAN ? 'Your turn' : `${SEAT_NAMES[v.turn]}'s turn`));
  }

  box.append(
    chip('', 'Round wind', tileEl(v.prevailingWind, { size: 'xs' })),
    chip('', 'Dealer', SEAT_NAMES[v.dealer]),
    chip('', 'Wall', String(v.wallRemaining)),
    chip('', 'Min faan', String(v.minFaan)),
  );
  for (const seat of [0, 1, 2, 3]) {
    box.append(chip('score', '', seatTag(seat, v.dealer), ` ${v.scores[seat]}`));
  }
}

function renderOpponents(v) {
  const box = $('opponents');
  box.replaceChildren();
  for (const seat of [1, 2, 3]) {
    const card = el('div', 'card');
    const title = el('h3');
    title.append(seatTag(seat, v.dealer));
    card.append(title);

    const hidden = el('div', 'tile-line');
    hidden.append(tilesEl(Array(v.handCounts[seat]).fill('back'), { size: 'xs' }));
    card.append(hidden);

    if (v.melds[seat].length > 0) {
      const melds = el('div', 'tile-line');
      melds.append(groupsEl(v.melds[seat].map((m) => meldTiles(m, seat)), { size: 'xs' }));
      card.append(melds);
    }
    if (v.flowers[seat].length > 0) {
      const flowers = el('div', 'tile-line');
      flowers.append(tilesEl(v.flowers[seat], { size: 'xs' }));
      card.append(flowers);
    }
    box.append(card);
  }
}

function renderDiscards(v) {
  const box = $('discards');
  box.replaceChildren();
  for (const seat of [0, 1, 2, 3]) {
    const row = el('div', 'discard-row');
    row.append(seatTag(seat, v.dealer));
    const pile = el('span', 'mj-row');
    const tiles = v.discards[seat];
    const highlightLast = v.phase === 'claim' && v.claim.kind === 'discard' && v.claim.discarder === seat;
    tiles.forEach((tile, i) => {
      const last = highlightLast && i === tiles.length - 1;
      pile.append(tileEl(tile, { size: 'sm', className: last ? 'mj-last' : '' }));
    });
    row.append(pile);
    box.append(row);
  }
}

function renderHand(v) {
  const box = $('my-hand');
  box.replaceChildren();
  const discardable = new Set(
    getLegalActions(state, HUMAN).filter((a) => a.type === 'discard').map((a) => a.tile),
  );
  for (const tile of sortTiles(v.myHand)) {
    const btn = el('button', 'tile');
    btn.type = 'button';
    btn.disabled = !discardable.has(tile);
    btn.append(tileEl(tile, { size: 'lg' }));
    btn.setAttribute('aria-label', discardable.has(tile) ? `Discard ${tileEl(tile).title}` : tileEl(tile).title);
    btn.addEventListener('click', () => humanAct({ type: 'discard', tile }));
    box.append(btn);
  }

  const mine = el('div', 'my-extras');
  if (v.melds[HUMAN].length > 0) {
    const melds = el('div', 'tile-line');
    melds.append(el('span', 'line-label', 'Your sets'));
    melds.append(groupsEl(v.melds[HUMAN].map((m) => meldTiles(m, HUMAN)), { size: 'md' }));
    mine.append(melds);
  }
  if (v.flowers[HUMAN].length > 0) {
    const flowers = el('div', 'tile-line');
    flowers.append(el('span', 'line-label', 'Your flowers'));
    flowers.append(tilesEl(v.flowers[HUMAN], { size: 'sm' }));
    mine.append(flowers);
  }
  $('my-melds').replaceChildren(mine);
}

/** Button content for a legal non-discard action: a word plus the tiles involved. */
function actionContent(action) {
  const robbing = state.phase === 'claim' && state.claim.kind !== 'discard';
  const label = action.type === 'win' && robbing ? 'Win (rob the kong)' : ACTION_LABELS[action.type];
  const parts = [label ?? 'Chow'];
  const claimTile = state.claim?.tile;
  if (action.type === 'chow') {
    parts.push(tilesEl(sortTiles([...action.tiles, claimTile]), { size: 'xs' }));
  } else if (action.type === 'pung') {
    parts.push(tilesEl([claimTile, claimTile, claimTile], { size: 'xs' }));
  } else if (action.type === 'kong') {
    parts.push(tilesEl([claimTile, claimTile, claimTile, claimTile], { size: 'xs' }));
  } else if (action.type === 'concealedKong' || action.type === 'addKong') {
    parts.push(tilesEl([action.tile, action.tile, action.tile, action.tile], { size: 'xs' }));
  } else if (action.type === 'win') {
    parts.push(tilesEl([claimTile], { size: 'xs' }));
  }
  return parts;
}

function renderActions() {
  const box = $('actions');
  box.replaceChildren();
  $('warning').textContent = '';

  for (const action of getLegalActions(state, HUMAN).filter((a) => a.type !== 'discard')) {
    const btn = el('button', 'action');
    btn.type = 'button';
    btn.append(...actionContent(action));
    btn.addEventListener('click', () => humanAct(action));
    box.append(btn);
  }

  // Explain why a winning hand cannot be declared.
  let preview = null;
  if (state.phase === 'claim' && state.claim.pending.includes(HUMAN)) {
    preview = previewWin(state, HUMAN, { tile: state.claim.tile });
  } else if (state.phase === 'discard' && state.turn === HUMAN && state.justDrew) {
    preview = previewWin(state, HUMAN, { selfDrawn: true });
  }
  if (preview && !preview.meetsMinimum) {
    const items = preview.items.map((i) => HAND_NAMES[i.id]).join(', ') || 'chicken hand';
    $('warning').textContent = `Winning hand worth ${preview.faan} faan, below the minimum of `
      + `${state.minFaan}. Scoring: ${items}.`;
  }
}

function renderResult(v) {
  const box = $('result');
  box.hidden = v.phase !== 'over';
  box.replaceChildren();
  if (v.phase !== 'over') return;

  const r = v.result;
  if (r.draw) {
    box.append(el('h2', '', 'Wall exhausted: draw. The dealer stays.'));
  } else {
    const how = r.selfDrawn
      ? 'self-draw'
      : r.robbedKong
        ? `robbing the kong of ${SEAT_NAMES[r.discarder]}`
        : `discard by ${SEAT_NAMES[r.discarder]}`;
    box.append(el('h2', '', `${SEAT_NAMES[r.winner]} wins by ${how}`));

    const hand = el('div', 'tile-line winning-hand');
    const melds = v.melds[r.winner].map((m) => m.tiles); // the hand is revealed, so show every tile
    if (melds.length > 0) hand.append(groupsEl(melds, { size: 'md' }));
    hand.append(tilesEl(sortTiles(r.winningHand), { size: 'md' }));
    box.append(hand);
    if (v.flowers[r.winner].length > 0) {
      const flowers = el('div', 'tile-line');
      flowers.append(el('span', 'line-label', 'Flowers'));
      flowers.append(tilesEl(v.flowers[r.winner], { size: 'sm' }));
      box.append(flowers);
    }

    box.append(el('p', '', `Faan: ${r.faan}${r.limit ? ' (limit)' : ''} | Points: ${r.points}`));
    const list = el('ul');
    for (const i of r.items) list.append(el('li', '', `${HAND_NAMES[i.id]} (${i.faan})`));
    box.append(list);
  }

  const payments = el('div', 'payments');
  r.deltas.forEach((d, i) => {
    const cell = el('span', `chip ${d > 0 ? 'gain' : d < 0 ? 'loss' : ''}`);
    cell.append(seatTag(i, v.dealer), ` ${d > 0 ? '+' : ''}${d}`);
    payments.append(cell);
  });
  box.append(payments);
}

function init() {
  const select = $('min-faan');
  for (let faan = 0; faan <= MAX_FAAN; faan += 1) {
    const option = el('option', '', String(faan));
    option.value = String(faan);
    if (faan === 3) option.selected = true;
    select.append(option);
  }
  $('new-game').addEventListener('click', newGame);
  $('next-hand').addEventListener('click', nextRound);
  newGame();
}

init();
