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
const AI_TURN_DELAY_MS = 450;
const AI_CALL_DELAY_MS = 750;
const DISPLAY_NAMES = ['You', 'AI 1', 'AI 2', 'AI 3'];
const WIND_CHAR = { we: '東', ws: '南', ww: '西', wn: '北' };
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
let lastCall = null;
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

function formatScore(n) {
  return n > 0 ? `+${n}` : String(n);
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

function chip(className, label, ...content) {
  const node = el('span', `chip${className ? ` ${className}` : ''}`);
  if (label) node.append(el('span', 'chip-label', label));
  node.append(...content);
  return node;
}

function seatTag(seat, dealer) {
  const box = el('span', 'seat-tag');
  box.append(el('span', 'seat-name', DISPLAY_NAMES[seat]), tileEl(seatWind(seat, dealer), { size: 'xs' }));
  return box;
}

/** Single seat to highlight as active on the table (avoids flashing multiple AIs during silent passes). */
function activeSeats(s) {
  if (s.phase === 'discard') return [s.turn];
  if (s.phase === 'claim') {
    if (s.claim.pending.includes(HUMAN)) return [HUMAN];
    return [s.claim.discarder];
  }
  return [];
}

function newGame() {
  const minFaan = Number($('min-faan').value);
  const difficulty = getSelectedDifficulty();
  const seed = Math.floor(Math.random() * 2 ** 31);
  lastCall = null;
  state = createGame({ seed, minFaan, difficulty, dealer: 0, prevailingWind: 'we', scores: [0, 0, 0, 0] });
  step();
}

function nextRound() {
  lastCall = null;
  state = nextHand(state);
  step();
}

function humanAct(action) {
  lastCall = null;
  state = applyAction(state, HUMAN, action);
  const delay = action.type === 'discard'
    ? AI_TURN_DELAY_MS
    : action.type === 'pass'
      ? 180
      : 0;
  step(delay);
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

/**
 * Resolve all remaining AI claim responses in one step so silent AI passes
 * never burn extra timer ticks or flash multiple seats.
 * Returns `{ seat, label }` if an AI claimed Pung/Chow/Kong, otherwise null.
 */
function resolveAiClaims() {
  let call = null;
  while (state.phase === 'claim' && !state.claim.pending.includes(HUMAN)) {
    const prevMelds = state.melds.map((m) => m.length);
    const seat = state.claim.pending[0];
    const view = getPlayerView(state, seat);
    const action = chooseAction(view, getLegalActions(state, seat), state.difficulty);
    state = applyAction(state, seat, action);

    if (state.phase === 'discard') {
      const melder = [0, 1, 2, 3].find((i) => state.melds[i].length > prevMelds[i]);
      if (melder !== undefined) {
        const m = state.melds[melder][state.melds[melder].length - 1];
        call = {
          seat: melder,
          label: m.type === 'kong' ? 'Kong' : m.type === 'pung' ? 'Pung' : 'Chow',
        };
      }
    }
  }
  return call;
}

/** Render, then advance AI turns at one clean beat per discard (pausing on Pung/Chow/Kong calls). */
function step(delayMs = AI_TURN_DELAY_MS) {
  autoPassForHuman();
  render();
  if (state.phase === 'over') return;
  if (state.phase === 'discard' && state.turn === HUMAN) return;
  if (state.phase === 'claim' && state.claim.pending.includes(HUMAN)) return;

  const current = state;
  setTimeout(() => {
    if (state !== current) return;

    if (state.phase === 'claim') {
      const call = resolveAiClaims();
      if (state.phase === 'over') {
        lastCall = null;
        render();
        return;
      }
      if (call) {
        lastCall = call;
        step(AI_CALL_DELAY_MS);
        return;
      }
      lastCall = null;
      if (state.phase === 'discard' && state.turn === HUMAN) {
        render();
        return;
      }
    }

    if (state.phase === 'discard' && state.turn !== HUMAN) {
      const seat = state.turn;
      const view = getPlayerView(state, seat);
      const action = chooseAction(view, getLegalActions(state, seat), state.difficulty);
      state = applyAction(state, seat, action);

      if (action.type === 'concealedKong' || action.type === 'addKong') {
        lastCall = { seat, label: 'Kong' };
        step(AI_CALL_DELAY_MS);
        return;
      }
      lastCall = null;
      step(AI_TURN_DELAY_MS);
    }
  }, delayMs);
}

function render() {
  const view = getPlayerView(state, HUMAN);
  $('next-hand').hidden = state.phase !== 'over';
  renderCompass(view);
  renderOpponents(view);
  renderDiscards(view);
  renderHand(view);
  renderActions();
  renderResult(view);
}

/**
 * Center square compass: 4-way seat wind + score indicators on each edge,
 * with round wind, wall count, min faan, AI difficulty, and active turn in the core.
 */
function renderCompass(v) {
  const active = v.phase === 'over' ? [] : activeSeats(state);

  for (const seat of [0, 1, 2, 3]) {
    const cell = $(`compass-seat-${seat}`);
    if (!cell) continue;
    const wind = seatWind(seat, v.dealer);
    const isDealer = seat === v.dealer;
    const isActive = active.includes(seat);
    const sig = `${wind}|${v.scores[seat]}|${isDealer}|${isActive}`;
    if (cell.dataset.sig === sig) continue;
    cell.dataset.sig = sig;

    cell.classList.toggle('is-active', isActive);
    cell.classList.toggle('is-dealer', isDealer);
    cell.replaceChildren(
      el('span', 'cs-wind', WIND_CHAR[wind]),
      el('span', 'cs-name', DISPLAY_NAMES[seat]),
      el('span', `cs-score ${v.scores[seat] > 0 ? 'score-pos' : v.scores[seat] < 0 ? 'score-neg' : ''}`, formatScore(v.scores[seat])),
    );
  }

  const core = $('compass-core');
  let phaseText = v.turn === HUMAN ? 'Your turn' : `${DISPLAY_NAMES[v.turn]}`;
  let turnClass = v.turn === HUMAN && v.phase === 'discard' ? ' is-yours' : '';

  if (v.phase === 'over') {
    phaseText = 'Hand over';
    turnClass = '';
  } else if (v.phase === 'claim' && v.claim.pending.includes(HUMAN)) {
    phaseText = v.claim.kind !== 'discard' ? 'Rob kong?' : 'Claim?';
    turnClass = ' is-yours';
  } else if (lastCall) {
    phaseText = `${DISPLAY_NAMES[lastCall.seat]} ${lastCall.label}!`;
    turnClass = ' is-call';
  } else if (v.phase === 'claim') {
    phaseText = v.claim.discarder === HUMAN ? 'Your discard' : `${DISPLAY_NAMES[v.claim.discarder]}`;
    turnClass = '';
  }

  const coreSig = `${v.prevailingWind}|${v.wallRemaining}|${v.minFaan}|${v.difficulty}|${phaseText}|${turnClass}`;
  if (core.dataset.sig === coreSig) return;
  core.dataset.sig = coreSig;

  const diffLabel = DIFFICULTY_LABELS[v.difficulty] || v.difficulty;
  core.replaceChildren(
    el('div', 'core-round', `${WIND_CHAR[v.prevailingWind]} Round`),
    el('div', 'core-wall', `${v.wallRemaining}`),
    el('div', 'core-wall-label', 'Wall left'),
    el('div', `core-turn${turnClass}`, phaseText),
    el('div', 'core-meta', `Min ${v.minFaan} · AI ${diffLabel}`),
  );
}

/**
 * Render the 3 AI edges (Top = AI 2, Right = AI 1, Left = AI 3).
 * Uses signature checks so unchanged opponent hands & melds are NEVER rebuilt.
 */
function renderOpponents(v) {
  const active = v.phase === 'over' ? [] : activeSeats(state);

  for (const seat of [1, 2, 3]) {
    const panel = $(`seat-${seat}`);
    if (!panel) continue;
    const isActive = active.includes(seat);
    panel.classList.toggle('is-active', isActive);

    const isSide = seat === 1 || seat === 3;

    // Compact meta tag (only on edges if needed)
    const meta = panel.querySelector('.edge-meta');
    const wind = seatWind(seat, v.dealer);
    const metaSig = `${wind}|${seat === v.dealer}`;
    if (meta.dataset.sig !== metaSig) {
      meta.dataset.sig = metaSig;
      meta.replaceChildren(
        el('span', 'edge-label', `${DISPLAY_NAMES[seat]} · ${WIND_CHAR[wind]}`),
      );
      if (seat === v.dealer) meta.append(el('span', 'dealer-dot', '東'));
    }

    // Face-down hand tiles: pure CSS top-down backs (no SVG reparsing, zero flicker)
    const handBox = panel.querySelector('.edge-hand');
    const count = v.handCounts[seat];
    const handSig = `${count}|${isSide}`;
    if (handBox.dataset.sig !== handSig) {
      handBox.dataset.sig = handSig;
      handBox.replaceChildren();
      for (let i = 0; i < count; i += 1) {
        handBox.append(el('span', isSide ? 'opp-back opp-back-side' : 'opp-back opp-back-top'));
      }
    }

    // Exposed melds & flowers
    const exposedBox = panel.querySelector('.edge-exposed');
    const meldSig = JSON.stringify(v.melds[seat]) + '|' + v.flowers[seat].join(',');
    if (exposedBox.dataset.sig !== meldSig) {
      exposedBox.dataset.sig = meldSig;
      exposedBox.replaceChildren();
      if (v.melds[seat].length > 0) {
        exposedBox.append(groupsEl(v.melds[seat].map((m) => meldTiles(m, seat)), { size: 'xs' }));
      }
      if (v.flowers[seat].length > 0) {
        const fl = el('span', 'flower-group');
        fl.append(tilesEl(v.flowers[seat], { size: 'xs' }));
        exposedBox.append(fl);
      }
    }
  }
}

/**
 * Render the 4 directional discard rivers around the center compass.
 * Only appends/updates changed tiles instead of destroying the whole river every turn!
 */
function renderDiscards(v) {
  for (const seat of [0, 1, 2, 3]) {
    const river = $(`discards-${seat}`);
    if (!river) continue;
    const tiles = v.discards[seat];
    const highlightLast = v.phase === 'claim' && v.claim.kind === 'discard' && v.claim.discarder === seat;
    const listSig = tiles.join(',');

    // Fast path: if only the highlight changed on the same tiles, just toggle .mj-last
    if (river.dataset.listSig === listSig) {
      const nodes = river.children;
      for (let i = 0; i < nodes.length; i += 1) {
        nodes[i].classList.toggle('mj-last', highlightLast && i === nodes.length - 1);
      }
      continue;
    }

    // Incremental append when 1 new discard was added (the common case!)
    const prevCount = Number(river.dataset.count || 0);
    if (tiles.length === prevCount + 1 && river.dataset.listSig && listSig.startsWith(river.dataset.listSig)) {
      if (river.lastElementChild) river.lastElementChild.classList.remove('mj-last');
      river.append(tileEl(tiles[tiles.length - 1], {
        size: 'sm',
        className: highlightLast ? 'mj-last' : '',
      }));
    } else {
      river.replaceChildren();
      tiles.forEach((tile, i) => {
        const last = highlightLast && i === tiles.length - 1;
        river.append(tileEl(tile, { size: 'sm', className: last ? 'mj-last' : '' }));
      });
    }

    river.dataset.listSig = listSig;
    river.dataset.count = String(tiles.length);
    river.scrollTop = river.scrollHeight;
  }
}

/**
 * Render the player's bottom hand and exposed sets.
 * Memoizes the hand tiles so AI turns NEVER destroy or redraw your hand SVGs!
 */
function renderHand(v) {
  const myArea = $('seat-0');
  const isMyTurn = v.phase !== 'over' && activeSeats(state).includes(HUMAN);
  myArea.classList.toggle('is-active', isMyTurn);

  const discardable = new Set(
    getLegalActions(state, HUMAN).filter((a) => a.type === 'discard').map((a) => a.tile),
  );
  const canDiscard = discardable.size > 0;

  let drawnTile = v.lastDrawnTile;
  const handCopy = [...v.myHand];
  if (drawnTile) {
    const idx = handCopy.indexOf(drawnTile);
    if (idx !== -1) handCopy.splice(idx, 1);
    else drawnTile = null;
  }
  const ordered = sortTiles(handCopy);

  const box = $('my-hand');
  box.classList.toggle('can-discard', canDiscard);

  const handSig = `${ordered.join(',')}|${drawnTile || ''}`;
  if (box.dataset.sig !== handSig) {
    box.dataset.sig = handSig;
    box.replaceChildren();

    const appendTileBtn = (tile, isDrawn) => {
      const btn = el('button', `tile${isDrawn ? ' tile-drawn' : ''}`);
      btn.type = 'button';
      btn.dataset.tile = tile;
      const tNode = tileEl(tile, { size: 'lg' });
      btn.append(tNode);
      btn.addEventListener('click', () => {
        if (!btn.disabled) humanAct({ type: 'discard', tile });
      });
      box.append(btn);
    };

    for (const tile of ordered) appendTileBtn(tile, false);
    if (drawnTile) appendTileBtn(drawnTile, true);
  }

  // Update disabled state & aria-label in place without touching the SVG DOM
  for (const btn of box.children) {
    const tile = btn.dataset.tile;
    const ok = discardable.has(tile);
    btn.disabled = !ok;
    const label = btn.firstElementChild?.title || tile;
    btn.setAttribute('aria-label', ok ? `Discard ${label}` : label);
  }

  // Your seat + running score pill (gains/losses always clearly visible)
  const scoreBar = $('my-score-bar');
  if (scoreBar) {
    const myScore = v.scores[HUMAN];
    const myWind = seatWind(HUMAN, v.dealer);
    const isDealer = v.dealer === HUMAN;
    const scoreSig = `${myWind}|${myScore}|${isDealer}`;
    if (scoreBar.dataset.sig !== scoreSig) {
      scoreBar.dataset.sig = scoreSig;
      const cls = myScore > 0 ? 'gain' : myScore < 0 ? 'loss' : '';
      const pill = el('span', `my-score-pill ${cls}`);
      pill.append(
        el('span', 'my-score-label', `You · ${WIND_CHAR[myWind]}`),
        el('span', 'my-score-val', `${formatScore(myScore)} pts`),
      );
      scoreBar.replaceChildren(pill);
    }
  }

  // Exposed sets & flowers
  const meldBox = $('my-melds');
  const meldSig = JSON.stringify(v.melds[HUMAN]) + '|' + v.flowers[HUMAN].join(',');
  if (meldBox.dataset.sig !== meldSig) {
    meldBox.dataset.sig = meldSig;
    meldBox.replaceChildren();
    if (v.melds[HUMAN].length > 0) {
      const melds = el('div', 'tile-line');
      melds.append(el('span', 'line-label', 'Sets'));
      melds.append(groupsEl(v.melds[HUMAN].map((m) => meldTiles(m, HUMAN)), { size: 'sm' }));
      meldBox.append(melds);
    }
    if (v.flowers[HUMAN].length > 0) {
      const flowers = el('div', 'tile-line');
      flowers.append(el('span', 'line-label', 'Flowers'));
      flowers.append(tilesEl(v.flowers[HUMAN], { size: 'sm' }));
      meldBox.append(flowers);
    }
  }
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
  const nonDiscards = getLegalActions(state, HUMAN).filter((a) => a.type !== 'discard');
  const actionSig = JSON.stringify(nonDiscards) + '|' + (state.claim?.tile || '');

  if (box.dataset.sig !== actionSig) {
    box.dataset.sig = actionSig;
    box.replaceChildren();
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
  }

  let preview = null;
  if (state.phase === 'claim' && state.claim.pending.includes(HUMAN)) {
    preview = previewWin(state, HUMAN, { tile: state.claim.tile });
  } else if (state.phase === 'discard' && state.turn === HUMAN && state.justDrew) {
    preview = previewWin(state, HUMAN, { selfDrawn: true });
  }
  const warningText = preview && !preview.meetsMinimum
    ? `Winning hand worth ${preview.faan} faan, below minimum ${state.minFaan} (${preview.items.map((i) => HAND_NAMES[i.id]).join(', ') || 'chicken hand'}).`
    : '';
  if ($('warning').textContent !== warningText) {
    $('warning').textContent = warningText;
  }
}

function renderResult(v) {
  const backdrop = $('result-backdrop');
  const box = $('result');
  backdrop.hidden = v.phase !== 'over';
  if (v.phase !== 'over') {
    box.dataset.sig = '';
    return;
  }
  const resSig = JSON.stringify(v.result);
  if (box.dataset.sig === resSig) return;
  box.dataset.sig = resSig;
  box.replaceChildren();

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
    const cell = el('span', `chip ${d > 0 ? 'gain' : d < 0 ? 'loss' : ''}${i === HUMAN ? ' is-you' : ''}`);
    cell.append(
      seatTag(i, v.dealer),
      el('span', 'delta-val', ` ${formatScore(d)}`),
      el('span', 'total-val', ` (Total ${formatScore(v.scores[i])})`),
    );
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
      renderCompass(getPlayerView(state, HUMAN));
    }
  });

  $('new-game').addEventListener('click', newGame);
  $('next-hand').addEventListener('click', nextRound);
  newGame();
}

init();
