import { HANDS, KINDS, FLOWERS, MAX_FAAN, payoutTable } from './engine.js';
import { HAND_TILES } from './hand-examples.js';
import { groupsEl, parseGroups, tileEl } from './tiles.js';

const faanFilter = document.getElementById('faan-filter');
const search = document.getElementById('search');
const list = document.getElementById('hands');
const payout = document.getElementById('payout');
const guide = document.getElementById('tile-guide');

const CATEGORIES = [...new Set(HANDS.map((h) => h.category))];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function addOption(select, value, label) {
  const option = el('option', '', label);
  option.value = value;
  select.append(option);
}

addOption(faanFilter, 'all', 'All');
for (let faan = 0; faan <= MAX_FAAN; faan += 1) addOption(faanFilter, String(faan), String(faan));

for (const row of payoutTable()) {
  const tr = el('tr');
  tr.append(el('td', '', String(row.faan)), el('td', '', String(row.points)));
  payout.append(tr);
}

// Tile guide: one picture of every tile, grouped by type. Hover (or long-press) a tile for its name.
const GUIDE_ROWS = [
  ['Characters', KINDS.filter((k) => k[0] === 'c')],
  ['Dots', KINDS.filter((k) => k[0] === 'd')],
  ['Bamboo', KINDS.filter((k) => k[0] === 'b')],
  ['Winds', ['we', 'ws', 'ww', 'wn']],
  ['Dragons', ['dr', 'dg', 'dw']],
  ['Flowers', FLOWERS],
];
for (const [name, tiles] of GUIDE_ROWS) {
  const row = el('div', 'guide-row');
  row.append(el('span', 'line-label', name));
  const box = el('span', 'mj-row');
  for (const t of tiles) {
    const cell = el('span', 'guide-cell');
    cell.append(tileEl(t, { size: 'md' }), el('span', 'guide-name', tileEl(t).title));
    box.append(cell);
  }
  row.append(box);
  guide.append(row);
}

function render() {
  const faan = faanFilter.value;
  const query = search.value.trim().toLowerCase();
  const matches = HANDS.filter((h) =>
    (faan === 'all' || h.faan === Number(faan))
    && (query === '' || `${h.name} ${h.description}`.toLowerCase().includes(query)),
  );

  list.replaceChildren();
  if (matches.length === 0) {
    list.append(el('p', '', 'No hands match.'));
    return;
  }

  for (const category of CATEGORIES) {
    const group = matches.filter((h) => h.category === category);
    if (group.length === 0) continue;
    const section = el('section', 'category');
    section.append(el('h2', '', category));
    for (const h of group) {
      const card = el('article', 'hand-card');
      const limit = h.faan >= MAX_FAAN ? ' (limit)' : '';
      card.append(el('h3', '', `${h.name}: ${h.faan} faan${limit}`));
      card.append(el('p', '', h.description));
      if (HAND_TILES[h.id]) {
        const pic = el('div', 'tile-line example-tiles');
        pic.append(groupsEl(parseGroups(HAND_TILES[h.id]), { size: 'sm' }));
        card.append(pic);
      } else {
        card.append(el('p', 'example', `Example: ${h.example}`));
      }
      if (h.available === false) {
        card.append(el('p', 'note', 'Not yet available in the game (needs kongs).'));
      }
      section.append(card);
    }
    list.append(section);
  }
}

faanFilter.addEventListener('change', render);
search.addEventListener('input', render);
render();
