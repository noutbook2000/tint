import { $, $$, el, tint } from './bands.js';
import { face, watch } from './faces.js';
import { t } from './text.js';

/* Where Tint helps: a stack of envelopes. What each one is for shows through its window,
   and the letter inside says what people usually keep to themselves. */
const LOOKS = [
  { pattern: 'grain', ink: '#1747d1' },
  { pattern: 'weave', ink: '#0a7a4c' },
  { pattern: 'pebbles', ink: '#1b1b1d' },
  { pattern: 'rings', ink: '#0a7f93' },
  { pattern: 'weave', ink: '#6a2bb0', nth: 1 },
  { pattern: 'digits', ink: '#2b2f7a' },
];

function envelope(use, i) {
  const row = el('div', 'use');
  row.style.setProperty('--own', LOOKS[i].ink);
  const canvas = el('canvas');
  canvas.setAttribute('aria-hidden', 'true');

  const name = el('h3');
  const button = el('button', '', use.name);
  button.type = 'button';
  button.setAttribute('aria-controls', `use-${i}`);
  name.append(button);

  const letter = el('div', 'letter');
  letter.id = `use-${i}`;
  const inside = el('div');
  const start = el('a', 'plain', t.useStart);
  start.href = 'round.html';
  // What the money is for stays in this browser: it must not get into an address or on the way to a server.
  start.addEventListener('click', () => sessionStorage.setItem('tint-for', use.title));
  inside.append(el('p', 'thought', `“${use.thought}”`), el('p', '', use.answer), start);
  letter.append(inside);

  const hole = el('div', 'window');
  hole.append(name, letter);
  row.append(canvas, face(LOOKS[i], -1), hole);
  return row;
}

export function buildUses(section) {
  const stack = $('.stack', section);
  const rows = t.uses.map(envelope);
  let now = 0;
  const open = (at) => {
    now = at;
    rows.forEach((row, i) => {
      row.classList.toggle('open', i === at);
      $('button', row).setAttribute('aria-expanded', String(i === at));
      $('.letter', row).inert = i !== at;
    });
  };
  rows.forEach((row, i) => row.addEventListener('click', (e) => { if (!e.target.closest('a')) open(i); }));
  stack.replaceChildren(...rows);
  open(0);

  // All letters take the same room, so the page below stays where it is when another envelope opens.
  // They are measured again when the font arrives and when a browser translates the page.
  const letters = $$('.letter > div', stack);
  const measured = new ResizeObserver(() => {
    section.style.setProperty('--letter', `${Math.max(...letters.map((x) => x.offsetHeight))}px`);
  });
  letters.forEach((x) => measured.observe(x));

  rows.forEach((row, i) => tint($('canvas', row), { ...LOOKS[i], seed: 60 + i }, $('.head', section), () => [section.offsetWidth, 460]));
  // Everybody is curious about the open letter.
  watch(section, () => {
    const b = $('.letter', rows[now]).getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
}
