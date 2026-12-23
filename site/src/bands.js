import './fonts.css';
import { paint } from './patterns.js';
import { onResize } from './viewport.js';

export const $ = (q, root = document) => root.querySelector(q);
export const $$ = (q, root = document) => [...root.querySelectorAll(q)];
export const el = (tag, cls = '', content = '') => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.textContent = content;
  return node;
};
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((done) => setTimeout(done, calm ? Math.min(ms, 60) : ms));
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export const money = (x) => {
  const cents = Math.round(x * 100);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
};

/* Your ink is red, so the red film opens your envelope. Nobody else ever gets red. */
export const MY_INKS = ['#ff2a1a', '#ff2a1a', '#ff4a34', '#ff6b55'];

/** Writes a number and tells CSS how wide it is in ems, so that it always fits its envelope. */
export function print(node, value) {
  node.textContent = value;
  node.style.setProperty('--em', [...value].reduce((w, ch) => w + (/\d/.test(ch) ? 0.9 : 0.42), 0).toFixed(2));
}

/* Tints: painted once per size of the element that holds them */
const tints = new Map();
export const repaintAll = () => tints.forEach(({ options, size }, canvas) => paint(canvas, options, ...size()));
const repaint = (host) => {
  for (const [canvas, x] of tints) {
    if (!canvas.isConnected) tints.delete(canvas);
    else if (x.host === host) paint(canvas, x.options, ...x.size());
  }
};
const resized = new ResizeObserver((list) => list.forEach((e) => repaint(e.target)));
export function tint(canvas, options, host = canvas.parentElement, size = () => [host.offsetWidth, host.offsetHeight]) {
  // A host that is already watched will not report its size again.
  if ([...tints.values()].some((x) => x.host === host)) paint(canvas, options, ...size());
  tints.set(canvas, { options, host, size });
  resized.observe(host);
}

/** Numbers are painted with a web font: repaint once it is here. */
export async function fontsReady() {
  await Promise.all([document.fonts.load('40px "Dela Gothic One"', '0123456789'), document.fonts.load('700 18px "Golos Text"', '0123456789')]);
  repaintAll();
}

/* The film: red light swallows red ink, so only the envelope printed in red gives up its number. */
export function film(stage) {
  const sheet = $('.film', stage);
  const bands = () => $$('.band', stage);
  const now = { x: 0, y: 0 };
  let goal = { x: 0, y: 0 };
  let seen = false;
  let touched = 0;
  let ticking = false;
  let stop = 0;

  const over = (band) => {
    const s = stage.getBoundingClientRect();
    const b = band.getBoundingClientRect();
    return { x: b.left - s.left + b.width / 2 - sheet.offsetWidth / 2, y: b.top - s.top + b.height / 2 - sheet.offsetHeight / 2 };
  };
  const place = () => {
    sheet.style.transform = `translate(${now.x}px, ${now.y}px)`;
    const number = $('.band.you strong', stage);
    if (!number) return;
    const s = stage.getBoundingClientRect();
    const b = number.getBoundingClientRect();
    const x = now.x + s.left - b.left;
    const y = now.y + s.top - b.top;
    const edge = [y, b.width - x - sheet.offsetWidth, b.height - y - sheet.offsetHeight, x];
    number.style.clipPath = sheet.hidden ? '' : `inset(${edge.map((v) => `${v.toFixed(1)}px`).join(' ')})`;
  };
  const tick = () => {
    now.x += (goal.x - now.x) * 0.14;
    now.y += (goal.y - now.y) * 0.14;
    place();
    ticking = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) > 0.5;
    if (ticking) requestAnimationFrame(tick);
  };
  const to = (p, jump = calm) => {
    goal = p;
    if (jump) { Object.assign(now, p); place(); return; }
    if (!ticking) { ticking = true; requestAnimationFrame(tick); }
  };
  const mine = () => bands().findIndex((b) => b.matches('.you'));
  const visit = (i, jump) => {
    const all = bands();
    if (!all.length) return;
    stop = (i + all.length) % all.length;
    to(over(all[stop]), jump);
  };

  const follow = (e) => {
    if (sheet.hidden) return;
    touched = Date.now();
    const s = stage.getBoundingClientRect();
    to({ x: e.clientX - s.left - sheet.offsetWidth / 2, y: e.clientY - s.top - sheet.offsetHeight / 2 });
  };
  stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.target.closest('.film')) follow(e); });
  // A finger that goes up or down scrolls the page, one that goes sideways moves the film.
  sheet.addEventListener('pointerdown', (e) => { sheet.setPointerCapture(e.pointerId); if (e.pointerType === 'mouse') follow(e); });
  stage.addEventListener('click', (e) => {
    const i = bands().indexOf(e.target.closest('.band'));
    if (i < 0 || sheet.hidden) return;
    touched = Date.now();
    visit(i);
  });
  sheet.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    touched = Date.now();
    visit(stop + step);
  });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(stage);
  // Left alone, it wanders to a neighbour and comes back to yours.
  const tour = [0, 1, 0, -1, 0];
  let at = 0;
  setInterval(() => {
    if (!seen || calm || sheet.hidden || document.hidden || Date.now() - touched < 5000) return;
    at = (at + 1) % tour.length;
    visit(mine() + tour[at]);
  }, 2400);
  onResize(() => visit(mine(), true));
  return { home: (jump) => { touched = Date.now(); visit(mine(), jump); }, place };
}
