import { random } from './patterns.js';

/* Everybody at the table has a face, printed in the ink of their envelope.
   They watch the film and cannot see a thing: that is the whole point. */

const f = (x) => +x.toFixed(1);

/** A circle cut out with scissors. */
function blob(rx, ry, seed) {
  const r = random(seed);
  const n = 9;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 1.05 + (r() - 0.5) * 0.13;
    return [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
  });
  const mid = (a, b) => `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
  return `M${mid(pts[n - 1], pts[0])}${pts.map((p, i) => `Q${f(p[0])} ${f(p[1])} ${mid(p, pts[(i + 1) % n])}`).join('')}Z`;
}

const line = (d, w = 7) => `<path class="halo" d="${d}" stroke-width="${w + 11}"/><path class="line" d="${d}" stroke-width="${w}"/>`;
const solid = (d) => `<path class="halo" d="${d}" stroke-width="11"/><path class="solid" d="${d}"/>`;
const hole = (d, w = 5) => `<path class="hole" d="${d}" stroke-width="${w}"/>`;

/* x, y, half width, half height, pupil, how far the lid hangs (0 to 1) */
const FACES = {
  you: {
    eyes: [[-37, -22, 27, 29, 13], [35, -25, 29, 31, 13]],
    nose: solid('M-7 14Q-2 1 7 13Q9 23 0 24Q-9 24-7 14Z'),
    mouth: [0, 47, 36], calm: line('M-34 42Q-6 66 33 39'),
  },
  weave: [
    { // hides behind a fringe
      eyes: [[-25, -14, 24, 25, 12], [27, -14, 23, 24, 12]],
      nose: solid('M-6 17Q2 8 9 18Q8 27 1 27Q-6 26-6 17Z'),
      mouth: [2, 50, 27], calm: line('M-20 51Q4 45 25 53'),
      over: ['M-66-60L-54-18', 'M-49-68L-36-26', 'M-30-70L-19-33', 'M-10-72L-3-31', 'M10-72L12-34', 'M31-70L28-28', 'M50-66L43-25', 'M67-58L57-15'].map((d) => line(d, 8)).join(''),
    },
    { // one eye is enough
      eyes: [[0, -14, 43, 38, 18]],
      nose: '', mouth: [0, 54, 24], calm: line('M-17 55Q2 63 19 51'),
      over: ['M-38-47L-48-63', 'M-16-58L-20-77', 'M11-59L14-78', 'M35-49L45-66'].map((d) => line(d, 7)).join(''),
    },
  ],
  grain: [
    { // never fully awake
      eyes: [[-34, -16, 27, 25, 11, 0.5], [34, -14, 27, 25, 11, 0.56]],
      nose: line('M4-10Q-3 14-11 29Q-2 36 9 31', 7),
      mouth: [1, 57, 25], calm: line('M-22 57Q-11 50-2 57T21 55'),
    },
    { // one eye bigger than the other
      eyes: [[-34, -18, 33, 34, 13], [38, -10, 19, 20, 10]],
      nose: solid('M4 4Q30 20 29 29Q12 34-1 29Q-3 15 4 4Z'),
      mouth: [-6, 53, 26], calm: `${line('M-29 50Q-2 59 25 46')}${hole('M-6 54Q-7 76 5 76Q17 74 13 51Z', 6)}`,
    },
  ],
  pebbles: [
    { // the moustache does the talking
      eyes: [[-36, -24, 15, 16, 8], [36, -24, 15, 16, 8]],
      nose: solid('M-13 4Q-11-13 2-12Q14-10 14 5Q11 16 0 16Q-11 15-13 4Z'),
      mouth: [0, 53, 17], calm: line('M-11 54Q1 58 12 53', 6),
      over: solid('M0 21Q-13 9-31 18Q-48 27-66 14Q-64 43-37 45Q-13 46 0 32Q13 46 37 45Q64 43 66 14Q48 27 31 18Q13 9 0 21Z') + line('M-50-52Q-36-61-22-52', 8) + line('M22-55Q37-63 51-51', 8),
    },
    { // all nose
      eyes: [[-19, -38, 18, 19, 9], [20, -38, 18, 19, 9]],
      nose: hole('M-30 4Q-29-22 1-22Q31-21 31 5Q29 31 0 31Q-29 30-30 4Z', 7) + '<path class="line" d="M-14 14Q-10 9-6 14M7 14Q11 9 15 14" stroke-width="6"/>',
      mouth: [0, 55, 30], calm: line('M-28 52Q0 68 29 50'),
    },
  ],
  rings: [
    { // thick round glasses
      eyes: [[-32, -14, 29, 29, 9], [32, -14, 29, 29, 9]], rim: 10,
      nose: line('M-4-13Q0-18 4-13', 9) + solid('M-7 22Q0 12 8 22Q7 31 0 31Q-7 30-7 22Z'),
      mouth: [0, 53, 23], calm: line('M-13 55Q0 49 14 56'),
      over: line('M-61-17L-78-24', 9) + line('M61-17L78-24', 9),
    },
    { // surprised by everything
      eyes: [[-25, -12, 18, 31, 9], [26, -12, 18, 31, 9]],
      nose: solid('M-5 27Q1 20 7 28Q5 35 0 34Q-5 34-5 27Z'),
      mouth: [0, 56, 20], calm: hole(blob(9, 11, 3), 7), calmAt: [1, 58],
      over: line('M-45-61Q-28-76-13-62', 8) + line('M14-65Q31-78 47-60', 8),
    },
  ],
  digits: [
    { // counts for a living
      eyes: [[-32, -10, 27, 21, 9, 0.18], [32, -10, 27, 21, 9, 0.18]], square: true, rim: 8,
      nose: line('M-4-11L4-11', 8) + line('M2 14Q12 27 0 29', 7),
      mouth: [0, 54, 24], calm: line('M-21 54L21 54'),
      over: line('M-56-46Q0-60 56-47', 11),
    },
    { // came straight from the theatre
      eyes: [[-31, -16, 26, 21, 11, 0.3], [32, -16, 26, 21, 11, 0.3]],
      nose: line('M-7 19Q0 26 7 19', 6),
      mouth: [0, 52, 24], calm: solid('M-26 49Q-13 36-1 43Q12 36 27 49Q14 66 0 66Q-14 66-26 49Z') + '<path class="cut" d="M-20 50Q0 55 21 50" stroke-width="4"/>',
      over: ['M-57-23L-71-32', 'M-49-34L-59-47', 'M57-23L71-32', 'M49-34L59-47'].map((d) => line(d, 7)).join('') + solid(blobAt(48, 28, 5, 5, 8)),
    },
  ],
};

function blobAt(x, y, rx, ry, seed) {
  return blob(rx, ry, seed).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${f(+a + x)} ${f(+b + y)}`);
}

const box = (rx, ry) => `M${-rx} ${-ry + 5}Q${-rx} ${-ry} ${-rx + 6} ${-ry}L${rx - 5} ${-ry - 2}Q${rx + 1} ${-ry} ${rx} ${-ry + 6}L${rx - 3} ${ry - 4}Q${rx - 5} ${ry + 1} ${rx - 11} ${ry}L${-rx + 9} ${ry + 1}Q${-rx + 2} ${ry} ${-rx + 1} ${ry - 7}Z`;

let serial = 0;
function eye([x, y, rx, ry, r, lid = 0], spec, i) {
  const id = `eye${serial++}`;
  const d = spec.square ? box(rx, ry) : blob(rx, ry, 11 + i * 7 + Math.round(rx * 3 + ry));
  const edge = -ry + lid * 2 * ry;
  const w = rx * 0.82;
  return `<g class="eye" transform="translate(${x} ${y})"><clipPath id="${id}"><path d="${d}"/></clipPath>
    <path class="halo" d="${d}" stroke-width="${(spec.rim ?? 6) + 9}"/><path class="white" d="${d}"/>
    <g class="awake"><g clip-path="url(#${id})"><g class="pupil" style="--rx:${f(Math.max(rx - r - 1, 3))}px;--ry:${f(Math.max(ry * (1 - lid) - r - 1, 3))}px;--y0:${f(lid * ry)}px"><path class="solid" d="${blob(r, r * 1.06, 5 + i)}"/></g>
    ${lid ? `<path class="lid" d="M${-rx - 9} ${-ry - 9}H${rx + 9}V${f(edge)}Q0 ${f(edge + 5)} ${-rx - 9} ${f(edge)}Z" stroke-width="6"/>` : ''}</g>
    <path class="rim" d="${d}" stroke-width="${spec.rim ?? 6}"/></g>
    <g class="shut">${spec.rim ? `<path class="rim" d="${d}" stroke-width="${spec.rim}"/>` : ''}<path class="line" d="M${f(-w)} ${f(-ry * 0.12)}Q0 ${f(ry * 0.62)} ${f(w)} ${f(-ry * 0.16)}M${f(-w * 0.62)} ${f(ry * 0.2)}L${f(-w * 0.78)} ${f(ry * 0.5)}M0 ${f(ry * 0.28)}V${f(ry * 0.62)}M${f(w * 0.62)} ${f(ry * 0.18)}L${f(w * 0.78)} ${f(ry * 0.48)}" stroke-width="6"/></g></g>`;
}

const grin = ([x, y, w]) => {
  const h = w * 0.95;
  const d = `M${f(-w)} ${f(-h * 0.2)}Q0 ${f(h * 0.12)} ${f(w)} ${f(-h * 0.24)}Q${f(w * 0.82)} ${f(h * 0.78)} ${f(w * 0.02)} ${f(h * 0.8)}Q${f(-w * 0.8)} ${f(h * 0.76)} ${f(-w)} ${f(-h * 0.2)}Z`;
  const teeth = `M${f(-w * 0.82)} ${f(-h * 0.07)}Q0 ${f(h * 0.16)} ${f(w * 0.82)} ${f(-h * 0.1)}Q${f(w * 0.72)} ${f(h * 0.22)} 0 ${f(h * 0.31)}Q${f(-w * 0.72)} ${f(h * 0.24)} ${f(-w * 0.82)} ${f(-h * 0.07)}Z`;
  return `<g class="glad" transform="translate(${x} ${y})">${solid(d)}<path class="white" d="${teeth}"/></g>`;
};
/* A whistle: it was not me. */
const whistle = ([x, y, w], side) =>
  `<g class="away" transform="translate(${x + side * w * 0.35} ${y})">${hole(blob(7.5, 8.5, 4), 7)}${[[-11, -19], [0, 0], [11, 19]].map(([a, b]) => line(`M${side * 21} ${a * 0.55}L${side * 34} ${b * 0.75}`, 5)).join('')}</g>`;

/** A face for an envelope. `nth` tells apart two people with the same pattern, `side` is where they look when they whistle. */
export function face({ pattern, ink, nth = 0, you = false }, side = 1) {
  const spec = you ? FACES.you : FACES[pattern][nth];
  const node = document.createElement('div');
  node.className = 'face';
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--own', Array.isArray(ink) ? ink[0] : ink);
  node.innerHTML = `<svg viewBox="-100 -100 200 200">${spec.eyes.map((e, i) => eye(e, spec, i)).join('')}${spec.nose}
    <g class="calm"${spec.calmAt ? ` transform="translate(${spec.calmAt})"` : ''}>${spec.calm}</g>${grin(spec.mouth)}${whistle(spec.mouth, side)}${spec.over ?? ''}</svg>`;
  node.eyes = spec.eyes;
  node.side = side;
  return node;
}

/** Turns the eyes: from -1 to 1 each way. */
export const glance = (node, dx, dy, nth) => {
  node.querySelectorAll('.pupil').forEach((pupil, i) => {
    if (nth !== undefined && nth !== i) return;
    pupil.style.setProperty('--dx', dx.toFixed(2));
    pupil.style.setProperty('--dy', dy.toFixed(2));
  });
};

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Everybody on a stage watches the red film. Without it they try to peek at a neighbour, mostly at you. */
export function watch(stage, target) { // `target`: a point to look at instead of the film
  const sheet = stage.querySelector('.film');
  const faces = () => [...stage.querySelectorAll('.face')];
  const plans = new WeakMap();
  let seen = false;
  const middle = (b) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });

  const look = (node, point) => {
    const b = node.firstElementChild.getBoundingClientRect();
    const k = b.width / 200;
    node.eyes.forEach(([x, y], i) => {
      let dx = (point.x - (b.left + b.width / 2 + x * k)) / (70 * k);
      let dy = (point.y - (b.top + b.height / 2 + y * k)) / (70 * k);
      const far = Math.max(1, Math.hypot(dx, dy));
      glance(node, dx / far, dy / far, i);
    });
  };
  // Alone at the table, you look at the seats that are still free.
  const neighbour = (node, all) => {
    const now = performance.now();
    let plan = plans.get(node);
    if (!plan || !plan.at.isConnected || (!calm && plan.until < now)) {
      const rest = all.filter((x) => x !== node);
      const here = rest.filter((x) => !x.closest('.empty'));
      const others = here.length ? here : rest;
      const yours = others.find((x) => x.closest('.you'));
      const at = (yours && (calm || Math.random() < 0.6) ? yours : others[Math.floor(Math.random() * others.length)]) ?? node;
      plan = { at, until: now + 1100 + Math.random() * 2400 };
      plans.set(node, plan);
    }
    return middle(plan.at.getBoundingClientRect());
  };
  const frame = () => {
    if (!seen) return;
    const all = faces();
    const film = target ? target() : sheet.hidden ? null : middle(sheet.getBoundingClientRect());
    for (const node of all) {
      const b = node.parentElement.getBoundingClientRect();
      // Red film swallows red ink: your own face gives way to your number.
      const under = film && node.closest('.you') && film.x > b.left && film.x < b.right && film.y > b.top && film.y < b.bottom;
      node.classList.toggle('under', Boolean(under));
      if (stage.dataset.mood === 'away') glance(node, node.side * 0.75, -0.8);
      else look(node, film ?? neighbour(node, all));
    }
    requestAnimationFrame(frame);
  };
  new IntersectionObserver(([e]) => {
    const was = seen;
    seen = e.isIntersecting;
    if (seen && !was) requestAnimationFrame(frame);
  }).observe(stage);
  if (calm) return;
  // Nobody blinks in step.
  setInterval(() => {
    if (!seen || document.hidden) return;
    const all = faces();
    const node = all[Math.floor(Math.random() * all.length)];
    node?.classList.add('blink');
    setTimeout(() => node?.classList.remove('blink'), 130);
  }, 900);
}
