// Security tints: the patterns printed inside envelopes so that nobody can read the letter through the paper.
export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const PAPER = '#fdfdfb';
const pick = (r, list) => list[Math.floor(r() * list.length)];

function grid(w, h, step, r, jitter, draw) {
  for (let y = -step; y < h + step; y += step) {
    for (let x = -step; x < w + step; x += step) {
      draw(x + (r() - 0.5) * jitter, y + (r() - 0.5) * jitter);
    }
  }
}

const draw = {
  // Pairs of short strokes thrown in every direction.
  confetti(c, w, h, ink, r) {
    const inks = Array.isArray(ink) ? ink : [ink];
    c.lineWidth = 3;
    c.lineCap = 'round';
    grid(w, h, 13, r, 9, (x, y) => {
      const a = (Math.floor(r() * 8) * Math.PI) / 8;
      const [dx, dy] = [Math.cos(a) * 6, Math.sin(a) * 6];
      const [nx, ny] = [-Math.sin(a) * 2.8, Math.cos(a) * 2.8];
      c.strokeStyle = pick(r, inks);
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(x - dx + nx * s, y - dy + ny * s);
        c.lineTo(x + dx + nx * s, y + dy + ny * s);
      }
      c.stroke();
    });
  },

  // Wood grain with knots.
  grain(c, w, h, ink, r) {
    const knots = Array.from({ length: Math.max(1, Math.round((w * h) / 90000)) }, () => ({
      x: r() * w,
      y: r() * h,
      rx: 60 + r() * 120,
      size: 14 + r() * 26,
    }));
    const p = Array.from({ length: 4 }, () => r() * 7);
    c.strokeStyle = ink;
    c.lineWidth = 2.4;
    const swell = (x, y0) =>
      16 * Math.sin(x / 230 + p[0] + y0 / 170) + 7 * Math.sin(x / 83 + p[1] + y0 / 41) + 2.5 * Math.sin(x / 31 + p[2] + y0 / 13);
    for (let y0 = -60; y0 < h + 60; y0 += 7) {
      c.beginPath();
      for (let x = -10; x <= w + 10; x += 7) {
        let y = y0 + swell(x, y0);
        for (const k of knots) {
          const d = y0 - k.y;
          y += Math.sign(d || 1) * k.size * Math.exp(-(((x - k.x) / k.rx) ** 2)) * Math.exp(-Math.abs(d) / 46);
        }
        if (x < 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    // The eye of each knot.
    for (const k of knots) {
      for (let q = k.size - 6; q > 1; q -= 6.5) {
        c.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * Math.PI * 2;
          const x = k.x + Math.cos(a) * k.rx * 0.95 * Math.sqrt(q / k.size);
          c.lineTo(x, k.y + swell(x, k.y) + Math.sin(a) * q);
        }
        c.stroke();
      }
    }
  },

  // Patches of hatching laid over each other like straw.
  weave(c, w, h, ink, r) {
    c.lineCap = 'round';
    grid(w, h, 38, r, 26, (x, y) => {
      const a = pick(r, [0.35, -0.35, 1.2, -1.2, 1.57]);
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const len = 34 + r() * 16;
      c.save();
      c.transform(cos, sin, -sin, cos, x, y);
      c.fillStyle = PAPER;
      c.fillRect(-len, -17, len * 2, 34);
      c.strokeStyle = ink;
      c.lineWidth = 3.4;
      c.beginPath();
      for (let i = -2; i <= 2; i++) {
        c.moveTo(-len + 3 + r() * 5, i * 6.6);
        c.lineTo(len - 3 - r() * 5, i * 6.6);
      }
      c.stroke();
      c.restore();
    });
  },

  // Little stones.
  pebbles(c, w, h, ink, r) {
    c.strokeStyle = ink;
    c.fillStyle = PAPER;
    c.lineWidth = 2.3;
    grid(w, h, 14, r, 10, (x, y) => {
      const n = 6;
      const size = 3.5 + r() * 6;
      const pts = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        const d = size * (0.65 + r() * 0.6);
        return [x + Math.cos(a) * d, y + Math.sin(a) * d];
      });
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      c.beginPath();
      c.moveTo(...mid(pts[n - 1], pts[0]));
      pts.forEach((q, i) => c.quadraticCurveTo(...q, ...mid(q, pts[(i + 1) % n])));
      c.closePath();
      c.fill();
      c.stroke();
    });
  },

  // Overlapping rings.
  rings(c, w, h, ink, r) {
    c.strokeStyle = ink;
    c.fillStyle = PAPER;
    c.lineWidth = 2.6;
    grid(w, h, 34, r, 22, (x, y) => {
      const size = 26 + r() * 14;
      c.beginPath();
      c.arc(x, y, size, 0, 7);
      c.fill();
      for (let q = size; q > 1; q -= 6.4) {
        c.beginPath();
        c.arc(x, y, q, 0, 7);
        c.stroke();
      }
    });
  },

  // Scrambled digits, as on the slip a bank sends a PIN in.
  digits(c, w, h, ink, r) {
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    grid(w, h, 13, r, 6, (x, y) => {
      c.font = `${r() < 0.5 ? 700 : 500} ${17 + r() * 5}px "Golos Text", sans-serif`;
      c.fillText(Math.floor(r() * 10), x, y);
    });
  },
};

/** Paints a tint on a canvas. `decoys` prints pale digits underneath: the red film swallows them. */
export function paint(canvas, { pattern, ink, seed = 1, decoys = false }, w, h) {
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  c.fillStyle = PAPER;
  c.fillRect(0, 0, w, h);
  const r = random(seed);
  if (decoys) {
    for (let i = 0; i < (w * h) / 5200; i++) {
      c.save();
      c.translate(r() * w, r() * h);
      c.rotate((r() - 0.5) * 1.6);
      c.font = `${34 + r() * 74}px "Dela Gothic One", sans-serif`;
      c.fillStyle = pick(r, ['#ffb9a6', '#ffd08f', '#ffa9c0', '#ffc7b5']);
      c.fillText(Math.floor(r() * 10), 0, 0);
      c.restore();
    }
  }
  draw[pattern](c, w, h, ink, r);
}
