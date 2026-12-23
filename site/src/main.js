import './style.css';
import './faces.css';
import { onResize } from './viewport.js';
import { $, $$, MY_INKS, clamp, el, film, fontsReady, money, print, tint, wait } from './bands.js';
import { face, glance, watch } from './faces.js';
import { t } from './text.js';
import { buildUses } from './uses.js';

const TARGET = 1200;
const people = [
  { id: 'olya', max: 270, pattern: 'weave', ink: '#0a7a4c' },
  { id: 'taras', max: 80, pattern: 'grain', ink: '#1747d1' },
  { id: 'mark', max: 330, pattern: 'pebbles', ink: '#1b1b1d' },
  { id: 'ira', max: 150, pattern: 'rings', ink: '#0a7f93' },
  { id: 'you', max: 300, pattern: 'confetti', ink: MY_INKS },
  { id: 'den', max: 250, pattern: 'digits', ink: '#2b2f7a' },
];

/** The same rule the contract applies to encrypted numbers, in cents. */
function split(target, maximums) {
  const a = [...maximums].sort((x, y) => x - y);
  if (a.reduce((s, x) => s + x, 0) < target) return { enough: false, charges: maximums.map(() => 0) };
  let level = 0;
  let paid = 0;
  a.forEach((x, k) => {
    level = Math.max(level, Math.ceil((target - paid) / (a.length - k)));
    paid += x;
  });
  return { enough: true, level, charges: maximums.map((x) => Math.min(x, level)) };
}

function buildBands(host, playing) {
  people.forEach((p, i) => {
    const mine = p.id === 'you';
    const band = el('div', `band ${p.id}`);
    band.dataset.id = p.id;
    const canvas = el('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    band.append(canvas, face({ pattern: p.pattern, ink: p.ink, you: mine }, i % 2 ? 1 : -1));
    if (mine) {
      const number = el('strong');
      if (!playing) print(number, money(p.max));
      number.setAttribute('aria-hidden', 'true');
      band.append(number);
    }
    if (mine && playing) {
      const input = el('input');
      Object.assign(input, { id: 'amount', inputMode: 'numeric', autocomplete: 'off', maxLength: 4, value: '300' });
      input.setAttribute('form', 'form');
      band.append(input);
    }
    band.append(el('span'));
    host.append(band);
    const options = { pattern: p.pattern, ink: p.ink, seed: 40 + i, decoys: mine };
    // In the practice round envelopes grow and shrink, so their canvases keep the largest size.
    if (playing) tint(canvas, options, host, () => [mine ? host.offsetWidth : Math.ceil(host.offsetWidth / 5), host.offsetHeight]);
    else tint(canvas, options, band);
  });
}

/* On the first screen the text covers some faces, so they look out from behind it.
   On a phone the envelopes lie in rows: a covered one keeps its face to itself. */
const hero = $('.hero');
function peep() {
  const text = $('.window', hero).getBoundingClientRect();
  for (const node of $$('.face', hero)) {
    const b = node.getBoundingClientRect();
    const rows = b.height < innerHeight / 2;
    const covered = !rows && b.left + b.width / 2 < text.right;
    const k = node.firstElementChild.clientWidth / 200;
    node.parentElement.classList.toggle('covered', rows && b.top + b.height * 0.15 < text.bottom);
    node.style.setProperty('--fy', covered ? `${text.top - 14 * k - (b.top + b.height / 2)}px` : '0px');
  }
}

/* Scroll scenes */
const progress = (section) => {
  const r = section.getBoundingClientRect();
  return clamp(-r.top / (r.height - section.firstElementChild.offsetHeight), 0, 1);
};

const hush = $('.hush');
function drawHush() {
  const p = progress(hush);
  const slide = clamp(p / 0.72, 0, 1);
  $('.front', hush).style.transform = `translateY(calc((100% - var(--below)) * ${(1 - slide) * 0.66}))`;
  $('.sheet', hush).style.transform = `translateY(calc(var(--vh) * ${slide * 46}))`;
}

const xray = $('.xray');
const example = split(TARGET * 100, people.map((p) => p.max * 100));
const top = Math.max(...people.map((p) => p.max));
function drawXray() {
  const p = progress(xray);
  const L = example.level / 100;
  const share = clamp((p - 0.1) / 0.68, 0, 1) * L;
  // On the way up the numbers go in tens, so they can be read and still add up. The exact share comes at the end.
  const shown = share > L - 0.01 ? L : Math.floor(share / 10) * 10;
  const names = parseFloat(getComputedStyle($('#cols')).paddingBottom); // the strip with names under the chart
  const h = $('#cols').clientHeight - names;
  const rise = (x) => Math.round((x / top) * h * devicePixelRatio) / devicePixelRatio; // whole pixels, or the text shakes
  const step = p >= 0.8 ? 3 : share >= 150 ? 2 : share >= 80 ? 1 : 0;
  const line = $('#step');
  if (line.textContent !== t.steps[step]) line.textContent = t.steps[step];
  let sum = 0;
  $$('.col', xray).forEach((col, i) => {
    const { max } = people[i];
    const paid = Math.min(max, shown);
    sum += paid;
    $('u', col).style.height = share < max ? `${rise(share)}px` : `${(max / top) * 100}%`;
    $('b', col).textContent = money(paid);
    col.classList.toggle('back', step === 3 && people[i].max > L);
  });
  $('#sum').textContent = money(Math.round(sum));
  $('#line').style.bottom = `${names + rise(share)}px`;
  $('#share').textContent = money(shown);
}

const truth = $('.truth');
function drawTruth() {
  const p = clamp((progress(truth) - 0.12) / 0.55, 0, 1);
  $('.cover', truth).style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`;
}

/* The warning, drawn: five open letters give the sixth away. */
function buildLeak() {
  $('#leak').replaceChildren(
    ...people.map((p, i) => {
      const cell = el('div', p.id, money(example.charges[i] / 100));
      cell.append(el('span', '', t.names[p.id]));
      return cell;
    }),
  );
}

function buildCols() {
  $('#cols').replaceChildren(
    ...people.map((p) => {
      const col = el('div', 'col');
      const max = el('i');
      max.style.height = `${(p.max / top) * 100}%`;
      const back = el('em');
      back.append(el('i', '', `${t.back} `), money(p.max - Math.min(p.max, example.level / 100)));
      back.style.bottom = `calc(${(p.max / top) * 100}% + 8px)`;
      const paid = el('u');
      paid.append(el('b'));
      col.append(max, paid, back, el('span', '', t.names[p.id]));
      return col;
    }),
  );
}

/* The practice round */
const play = $('.play');
const state = { step: 'ask', mine: 300, result: null };
let amount;
const myBand = () => $('.band.you', play);
let playFilm;

function showPlay() {
  const { step, result, mine } = state;
  const verdict = step === 'done';
  $('.talk').classList.toggle('verdict', verdict);
  $('#form').hidden = step !== 'ask';
  const words = {
    ask: [t.ask, t.askNote],
    sealing: [t.sealed, ''],
    ready: [t.ready, ''],
    counting: [t.counting, ''],
    done: result && (result.enough ? [t.enough, t.enoughText] : [t.short, t.shortText]),
  }[step];
  $('#headline').textContent = words[0];
  $('#detail').textContent = verdict ? `${words[1]}\n${t.yours(money(result.mine), money(mine - result.mine))}` : words[1];
  $('#detail').hidden = !words[1];
  const go = $('#go');
  go.hidden = step !== 'ready';
  go.textContent = t.count;
  $('#real').hidden = !verdict;
  $('.film', play).hidden = !verdict;
  play.classList.toggle('busy', step === 'counting');
  play.dataset.mood = step === 'counting' ? 'shut' : verdict ? (result.enough ? 'glad' : 'away') : '';
  if (verdict) print($('strong', myBand()), money(result.mine));
  $('.talk .note').hidden = verdict;
}

function resetPlay() {
  state.step = 'ask';
  $$('.band', play).forEach((b) => b.classList.toggle('in', b.dataset.id === 'you'));
  myBand().classList.add('open');
  showPlay();
  playFilm?.place();
}

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (amount.value === '') { amount.focus(); return; }
  state.mine = +amount.value;
  myBand().classList.remove('open');
  state.step = 'sealing';
  showPlay();
  await wait(900);
  for (const id of ['ira', 'olya', 'den', 'mark', 'taras']) {
    $(`.band.${id}`, play).classList.add('in');
    await wait(330);
  }
  await wait(300);
  state.step = 'ready';
  showPlay();
  $('#go').focus({ preventScroll: true });
});
$('#go').addEventListener('click', async () => {
  state.step = 'counting';
  showPlay();
  await wait(1700);
  const maximums = people.map((p) => (p.id === 'you' ? state.mine : p.max) * 100);
  const { enough, charges } = split(TARGET * 100, maximums);
  state.result = { enough, mine: charges[4] / 100 };
  state.step = 'done';
  showPlay();
  playFilm.home(true);
});

$('#again').addEventListener('click', resetPlay);

/* Words */
function speak() {
  $$('[data-t]').forEach((n) => { n.textContent = t[n.dataset.t]; });
  $$('[data-html]').forEach((n) => { n.innerHTML = t[n.dataset.html]; });
  $$('.film').forEach((n) => n.setAttribute('aria-label', t.filmHint));
  $('#seen').replaceChildren(...t.seen.map((x) => el('li', '', x)));
  $$('.band').forEach((b) => { $('span', b).textContent = t.names[b.dataset.id]; });
  buildCols();
  buildLeak();
  amount.setAttribute('aria-label', t.inputLabel);
  showPlay();
  drawXray();
}
function start() {
  buildBands($('.hero .bands'), false);
  buildBands($('.play .bands'), true);
  amount = $('#amount');
  amount.addEventListener('input', () => { amount.value = amount.value.replace(/\D/g, '').slice(0, 4); });
  resetPlay();
  speak();
  buildUses($('.uses'));
  tint($('.front canvas'), { pattern: 'grain', ink: '#1747d1', seed: 7 });
  tint($('.cover canvas'), { pattern: 'digits', ink: '#1b1b1d', seed: 9 });
  // Taras says yes and looks away; nobody looks under the cover.
  const taras = face({ pattern: 'grain', ink: '#1747d1' });
  glance(taras, 0.95, -0.7);
  $('.front canvas').after(taras);
  $('.cover canvas').after(face({ pattern: 'digits', ink: '#1b1b1d' }));
  $('.cover').dataset.mood = 'shut';
  const heroFilm = film(hero);
  playFilm = film(play);
  heroFilm.home(true);
  watch(hero);
  watch(play);
  new ResizeObserver(peep).observe($('.window', hero)); // a browser that translates the page makes the text longer
  const scenes = [[hush, drawHush], [xray, drawXray], [truth, drawTruth]].map(([section, paint]) => ({ section, paint, at: -1 }));
  let waiting = false;
  // Only the scene that moves is painted, once per frame.
  const draw = (all) => {
    waiting = false;
    for (const scene of scenes) {
      const at = progress(scene.section);
      if (all !== true && at === scene.at) continue;
      scene.at = at;
      scene.paint();
    }
  };
  addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(draw); } }, { passive: true });
  onResize(() => { draw(true); peep(); });
  draw(true);
  // The page is built after the browser has looked for the place in the address, so go there ourselves.
  let reading = false;
  for (const e of ['touchstart', 'wheel', 'keydown']) addEventListener(e, () => { reading = true; }, { once: true, passive: true });
  const arrive = () => { if (!reading && location.hash === '#play' && scrollY < play.offsetTop) play.scrollIntoView({ behavior: 'instant' }); };
  arrive();
  fontsReady().then(() => { peep(); arrive(); });
}
start();
