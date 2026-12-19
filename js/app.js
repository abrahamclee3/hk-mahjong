import {
  DIFFICULTIES,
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
const DISPLAY_NAMES = ['You', 'AI 1', 'AI 2', 'AI 3'];
const DIFFICULTY_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const STORAGE_DIFFICULTY_KEY = 'hk-mahjong-difficulty';

const HAND_NAMES = Object.fromEntries(HANDS.map((h) => [h.id, h.name]));
const ACTION_LABELS = {
  selfWin: 'Win (Self-draw)',
  win: 'Win',
  kong: 'Kong',
  concealedKong: 'Concealed Kong',
  addKong: 'Add to Kong',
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

function getSelectedDifficulty() {
  const val = $('difficulty').value;
  return DIFFICULTIES.includes(val) ? val : 'medium';
}

function loadSavedDifficulty() {
  try {
    const saved = localStorage.getItem(STORAGE_DIFFICULTY_KEY);
    return DIFFICULTIES.includes(saved) ? saved : 'medium';
  } catch {
    return 'medium';
  }
}

function saveDifficulty(diff) {
  try {
    localStorage.setItem(STORAGE_DIFFICULTY_KEY, diff);
  } catch {
    // ignore storage errors in private mode
  }
}

/** Small labelled badge used in the compass bar. */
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

/** Seat name followed by that seat's wind tile and optional dealer pip. */
function seatTag(seat, dealer, showDealer = false) {
  const box = el('span', 'seat-tag');
  box.append(el('span', 'seat-name', DISPLAY_NAMES[seat]), tileEl(seatWind(seat, dealer), { size: 'xs' }));
  if (showDealer && seat === dealer) {
    box.append(el('span', 'dealer-badge', 'Dealer'));
  }
  return box;
}

function formatScore(n) {
  return n > 0 ? `+${n}` : String(n);
}

/** Seats that must respond before the game can move on. */
function actingSeats(s) {
  if (s.phase === 'discard') return [s.turn];
  if (s.phase === 'claim') return [...s.claim.pending];
  return [];
}

function newGame() {
  const minFaan = Number($('min-faan').value);
  const difficulty = getSelectedDifficulty();
  // Randomness lives in the UI only; the engine is deterministic given the seed.
  const seed = Math.floor(Math.random() * 2 ** 31);
  state = createGame({ seed, minFaan, difficulty, dealer: 0, prevailingWind: 'we', scores: [0, 0, 0, 0] });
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
    const view = getPlayerView(state, seat);
    const action = chooseAction(view, getLegalActions(state, seat), state.difficulty);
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
    box.append(chip('phase', `${DISPLAY_NAMES[v.claim.discarder]} declares kong`, tileEl(v.claim.tile, { size: 'xs' })));
  } else if (v.phase === 'claim') {
    box.append(chip('phase', 'Claim on', tileEl(v.claim.tile, { size: 'xs' })));
  } else {
    box.append(chip('phase', '', v.turn === HUMAN ? 'Your turn' : `${DISPLAY_NAMES[v.turn]}'s turn`));
  }

  box.append(
    chip('', 'Round', tileEl(v.prevailingWind, { size: 'xs' })),
    chip('', 'Wall', String(v.wallRemaining)),
    chip('', 'Min faan', String(v.minFaan)),
    chip('diff-chip', 'AI', DIFFICULTY_LABELS[v.difficulty] || v.difficulty),
  );
}

function renderOpponents(v) {
  const active = actingSeats(state);
  for (const seat of [1, 2, 3]) {
    const panel = $(`seat-${seat}`);
    if (!panel) continue;
    panel.replaceChildren();
    panel.classList.toggle('is-active', v.phase !== 'over' && active.includes(seat));

    const header = el('div', 'seat-header');
    header.append(seatTag(seat, v.dealer, true));
    const scoreClass = v.scores[seat] > 0 ? 'score-pos' : v.scores[seat] < 0 ? 'score-neg' : '';
    header.append(el('span', `seat-score ${scoreClass}`, `${formatScore(v.scores[seat])} pts`));
    panel.append(header);

    const hidden = el('div', 'opp-hand');
    hidden.append(tilesEl(Array(v.handCounts[seat]).fill('back'), { size: 'xs' }));
    panel.append(hidden);

    if (v.melds[seat].length > 0 || v.flowers[seat].length > 0) {
      const tableTiles = el('div', 'opp-exposed');
      if (v.melds[seat].length > 0) {
        tableTiles.append(groupsEl(v.melds[seat].map((m) => meldTiles(m, seat)), { size: 'xs' }));
      }
      if (v.flowers[seat].length > 0) {
        const fl = el('span', 'flower-group');
        fl.append(tilesEl(v.flowers[seat], { size: 'xs' }));
        tableTiles.append(fl);
      }
      panel.append(tableTiles);
    }
  }
}

function renderDiscards(v) {
  const box = $('discards');
  box.replaceChildren();
  for (const seat of [0, 1, 2, 3]) {
    const row = el('div', 'discard-row');
    row.append(seatTag(seat, v.dealer));
    const pile = el('span', 'mj-row discard-pile');
    const tiles = v.discards[seat];
    const highlightLast = v.phase === 'claim' && v.claim.kind === 'discard' && v.claim.discarder === seat;
    if (tiles.length === 0) {
      pile.append(el('span', 'empty-discard', '—'));
    } else {
      tiles.forEach((tile, i) => {
        const last = highlightLast && i === tiles.length - 1;
        pile.append(tileEl(tile, { size: 'sm', className: last ? 'mj-last' : '' }));
      });
    }
    row.append(pile);
    box.append(row);
  }
}

function renderHand(v) {
  const header = $('my-header');
  header.replaceChildren();
  header.append(seatTag(HUMAN, v.dealer, true));
  const scoreClass = v.scores[HUMAN] > 0 ? 'score-pos' : v.scores[HUMAN] < 0 ? 'score-neg' : '';
  header.append(el('span', `seat-score ${scoreClass}`, `${formatScore(v.scores[HUMAN])} pts`));
  const myArea = header.closest('.my-area');
  if (myArea) {
    myArea.classList.toggle('is-active', v.phase !== 'over' && actingSeats(state).includes(HUMAN));
  }

  const box = $('my-hand');
  box.replaceChildren();
  const discardable = new Set(
    getLegalActions(state, HUMAN).filter((a) => a.type === 'discard').map((a) => a.tile),
  );

  // Separate the single newly drawn tile on the right, just like a real mahjong rack
  let drawnTile = v.lastDrawnTile;
  const handCopy = [...v.myHand];
  if (drawnTile) {
    const idx = handCopy.indexOf(drawnTile);
    if (idx !== -1) handCopy.splice(idx, 1);
    else drawnTile = null;
  }
  const ordered = sortTiles(handCopy);

  const appendTileBtn = (tile, isDrawn) => {
    const btn = el('button', `tile${isDrawn ? ' tile-drawn' : ''}`);
    btn.type = 'button';
    btn.disabled = !discardable.has(tile);
    btn.append(tileEl(tile, { size: 'lg' }));
    const label = tileEl(tile).title;
    btn.setAttribute('aria-label', discardable.has(tile) ? `Discard ${label}` : label);
    btn.addEventListener('click', () => humanAct({ type: 'discard', tile }));
    box.append(btn);
  };

  for (const tile of ordered) appendTileBtn(tile, false);
  if (drawnTile) appendTileBtn(drawnTile, true);

  const mine = el('div', 'my-extras');
  if (v.melds[HUMAN].length > 0) {
    const melds = el('div', 'tile-line');
    melds.append(el('span', 'line-label', 'Sets'));
    melds.append(groupsEl(v.melds[HUMAN].map((m) => meldTiles(m, HUMAN)), { size: 'sm' }));
    mine.append(melds);
  }
  if (v.flowers[HUMAN].length > 0) {
    const flowers = el('div', 'tile-line');
    flowers.append(el('span', 'line-label', 'Flowers'));
    flowers.append(tilesEl(v.flowers[HUMAN], { size: 'sm' }));
    mine.append(flowers);
  }
  $('my-melds').replaceChildren(mine);
}

/** Button content for a legal non-discard action: a word plus the tiles involved. */
function actionContent(action) {
  const robbing = state.phase === 'claim' && state.claim.kind !== 'discard';
  const label = action.type === 'win' && robbing ? 'Win (Rob Kong)' : ACTION_LABELS[action.type];
  const parts = [el('span', 'action-label', label ?? 'Chow')];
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

  const nonDiscards = getLegalActions(state, HUMAN).filter((a) => a.type !== 'discard');
  box.classList.toggle('has-actions', nonDiscards.length > 0);

  for (const action of nonDiscards) {
    const variant = action.type === 'win' || action.type === 'selfWin'
      ? 'action-win'
      : action.type === 'pass'
        ? 'action-pass'
        : 'action-meld';
    const btn = el('button', `action ${variant}`);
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
  const backdrop = $('result-backdrop');
  const box = $('result');
  backdrop.hidden = v.phase !== 'over';
  box.replaceChildren();
  if (v.phase !== 'over') return;

  const r = v.result;
  if (r.draw) {
    box.append(el('h2', 'result-title', 'Wall Exhausted — Draw'));
    box.append(el('p', 'result-sub', 'No winner this hand. The dealer keeps East.'));
  } else {
    const how = r.selfDrawn
      ? 'self-draw'
      : r.robbedKong
        ? `robbing the kong of ${DISPLAY_NAMES[r.discarder]}`
        : `discard by ${DISPLAY_NAMES[r.discarder]}`;
    box.append(el('h2', 'result-title', `${DISPLAY_NAMES[r.winner]} Wins`));
    box.append(el('p', 'result-sub', `Won by ${how}`));

    const hand = el('div', 'tile-line winning-hand');
    const melds = v.melds[r.winner].map((m) => m.tiles);
    if (melds.length > 0) hand.append(groupsEl(melds, { size: 'md' }));
    hand.append(tilesEl(sortTiles(r.winningHand), { size: 'md' }));
    box.append(hand);

    if (v.flowers[r.winner].length > 0) {
      const flowers = el('div', 'tile-line');
      flowers.append(el('span', 'line-label', 'Flowers'));
      flowers.append(tilesEl(v.flowers[r.winner], { size: 'sm' }));
      box.append(flowers);
    }

    const summary = el('div', 'result-summary');
    summary.append(
      chip('phase', 'Faan', `${r.faan}${r.limit ? ' (Limit)' : ''}`),
      chip('', 'Points', String(r.points)),
    );
    box.append(summary);

    const list = el('ul', 'faan-list');
    for (const i of r.items) {
      const li = el('li');
      li.append(el('span', '', HAND_NAMES[i.id]), el('span', 'faan-val', `${i.faan} faan`));
      list.append(li);
    }
    box.append(list);
  }

  const payments = el('div', 'payments');
  r.deltas.forEach((d, i) => {
    const cell = el('span', `chip ${d > 0 ? 'gain' : d < 0 ? 'loss' : ''}`);
    cell.append(seatTag(i, v.dealer), ` ${formatScore(d)}`);
    payments.append(cell);
  });
  box.append(payments);

  const footer = el('div', 'result-actions');
  const nextBtn = el('button', 'btn-gold', 'Deal Next Hand');
  nextBtn.type = 'button';
  nextBtn.addEventListener('click', nextRound);
  const newBtn = el('button', 'btn-wood', 'New Game');
  newBtn.type = 'button';
  newBtn.addEventListener('click', newGame);
  footer.append(nextBtn, newBtn);
  box.append(footer);
}

function init() {
  const select = $('min-faan');
  for (let faan = 0; faan <= MAX_FAAN; faan += 1) {
    const option = el('option', '', String(faan));
    option.value = String(faan);
    if (faan === 3) option.selected = true;
    select.append(option);
  }

  const diffSelect = $('difficulty');
  diffSelect.value = loadSavedDifficulty();
  diffSelect.addEventListener('change', () => {
    const diff = getSelectedDifficulty();
    saveDifficulty(diff);
    if (state) {
      state = { ...state, difficulty: diff };
      renderStatus(getPlayerView(state, HUMAN));
    }
  });

  $('new-game').addEventListener('click', newGame);
  $('next-hand').addEventListener('click', nextRound);
  newGame();
}

init();
