// Phone browsers hide their bars while you scroll, and some of them resize the page each time. Scenes measured in
// screens would grow under the finger and throw the reader into another one. So on a phone the height of the screen
// is measured at the top of the page and stays the same until the phone is turned.
const phone = matchMedia('(pointer: coarse)').matches;
const listeners = new Set();
let width = 0;

function smallest() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;visibility:hidden;height:100vh;height:100svh';
  document.documentElement.append(probe);
  const { height } = probe.getBoundingClientRect();
  probe.remove();
  return height;
}

function measure() {
  const typing = document.activeElement?.matches('input, select'); // the keyboard takes a part of the screen
  if (phone && innerWidth === width && (scrollY > 0 || typing)) return;
  width = innerWidth;
  if (phone) document.documentElement.style.setProperty('--vh', `${smallest() / 100}px`);
  listeners.forEach((f) => f());
}

measure();
addEventListener('resize', measure);

/** Runs `f` when the layout really changes, not every time the bars move. */
export const onResize = (f) => listeners.add(f);
