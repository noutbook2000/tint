import './style.css';
import './round.css';
import './faces.css';
import { isAddress } from 'viem';

import { $, $$, MY_INKS, el, film, fontsReady, money, print, tint, wait } from './bands.js';
import * as net from './chain.js';
import { face, watch } from './faces.js';
import { newSecret, openNote, readSecret } from './invite.js';
import { confirmAccount, connect, disconnect, isCutOff, isUnshared, offerNetwork, onWallet, restore, wallet, wallets } from './wallet.js';

const { Stage } = net;
const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const people = (n) => ['', 'One envelope', 'Two envelopes', 'Three envelopes', 'Four envelopes', 'Five envelopes', 'Six envelopes', 'Seven envelopes', 'Eight envelopes', 'Nine envelopes', 'Ten envelopes'][n];

/* One look per seat, the same for everybody. Only your own envelope is always red. */
const LOOKS = [
  { pattern: 'weave', ink: '#0a7a4c' },
  { pattern: 'grain', ink: '#1747d1' },
  { pattern: 'pebbles', ink: '#1b1b1d' },
  { pattern: 'rings', ink: '#0a7f93' },
  { pattern: 'digits', ink: '#2b2f7a' },
  { pattern: 'weave', ink: '#6a2bb0', nth: 1 },
  { pattern: 'pebbles', ink: '#1747d1', nth: 1 },
  { pattern: 'rings', ink: '#1b1b1d', nth: 1 },
  { pattern: 'grain', ink: '#0a7a4c', nth: 1 },
  { pattern: 'digits', ink: '#6a2bb0', nth: 1 },
];

const page = $('#round');
const host = $('#bands');
const state = {
  link: null, // the secret from the address bar
  round: undefined, // undefined: not read yet, null: does not exist
  title: '',
  names: [],
  shared: false,
  mine: null, // your decrypted numbers
  enough: null,
  busy: null, // { title, step }
  problem: '',
  recipient: '',
};
let sheet;

/* Envelopes on the table */
function band(key, look, seed) {
  const node = el('div', 'band');
  node.dataset.key = key;
  const canvas = el('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const paper = el('div', 'paper');
  paper.append(canvas);
  node.append(paper, face({ ...look, you: key === 'you' }, seed % 2 ? 1 : -1));
  if (key === 'you') {
    node.classList.add('you');
    const number = el('strong');
    number.setAttribute('aria-hidden', 'true');
    const letter = el('div', 'letter');
    letter.innerHTML =
      '<input id="amount" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0" aria-label="Your maximum in dollars">' +
      '<label>from <input id="name" autocomplete="off" maxlength="24" placeholder="your name"></label>';
    node.append(number, letter);
  }
  node.append(el('span'));
  const size = () => [Math.ceil(host.offsetWidth * (key === 'you' ? 1 : 0.42)), host.offsetHeight];
  tint(canvas, { ...look, seed, decoys: key === 'you' }, host, size);
  return node;
}

function drawBands() {
  const { round } = state;
  const me = myIndex();
  const seats = round ? round.seats : state.link ? 0 : Number($('#seats').value);
  const asking = canJoin();
  // Before the round exists the first envelope is yours; afterwards everyone keeps their seat.
  const filled = round ? round.members.length : seats;
  const wanted = [];
  for (let i = 0; i < seats; i++) {
    const mine = round ? i === me || (me < 0 && asking && i === filled) : i === 0;
    const key = mine ? 'you' : `seat${i}`;
    const empty = round ? i >= filled : false;
    const name = mine ? 'You' : round ? (empty ? 'free' : state.names[i] || short(round.members[i])) : '';
    wanted.push({ key, empty: empty && !mine, name });
  }
  if (round && round.stage !== Stage.Joining) wanted.splice(filled);

  const now = new Map($$('.band', host).map((b) => [b.dataset.key, b]));
  for (const [i, w] of wanted.entries()) {
    let node = now.get(w.key);
    now.delete(w.key);
    if (!node) {
      node = band(w.key, w.key === 'you' ? { pattern: 'confetti', ink: MY_INKS } : LOOKS[i], 40 + i);
      host.append(node);
      node.offsetWidth; // so that the envelope slides in
    }
    if (host.children[i] !== node) host.insertBefore(node, host.children[i] ?? null);
    const open = w.key === 'you' && asking;
    node.classList.toggle('open', open);
    node.classList.toggle('in', asking ? w.key === 'you' : true);
    node.classList.toggle('empty', w.empty);
    $('span', node).textContent = w.name;
  }
  for (const node of now.values()) {
    node.classList.remove('in', 'open');
    if (!node.dataset.gone) {
      node.dataset.gone = '1';
      setTimeout(() => (node.classList.contains('in') ? delete node.dataset.gone : node.remove()), 700);
    }
  }
}

/* Where we are */
const myIndex = () => state.round?.members.findIndex((m) => same(m, wallet.address)) ?? -1;
const isHost = () => same(state.round?.host, wallet.address);
const hostName = () => state.names[state.round.members.findIndex((m) => same(m, state.round.host))] || 'Whoever started the round';
const full = () => state.round.members.length === state.round.seats;
const canJoin = () => {
  const { round } = state;
  if (!round || round.stage !== Stage.Joining || full() || myIndex() >= 0) return false;
  return state.shared || !isHost();
};

/** What the screen says and which buttons it has. */
function view() {
  const { link, round, busy, enough, title } = state;
  if (busy) return { head: busy.title, detail: busy.step };
  if (!net.addresses.pot || !net.addresses.dollars) return { head: 'Real rounds open soon.', detail: 'The contract is not on BNB testnet yet.', main: ['Practice instead', () => { location.href = './#play'; }] };
  if (!link) {
    return { create: true, main: ['Create the round', create], second: ['Practice without a wallet', () => { location.href = './#play'; }], note: 'BNB testnet. The dollars are test dollars, the encryption is real.' };
  }
  if (round === undefined) return { head: 'Opening the link', detail: '' };
  if (round === null) return { head: 'There is no round behind this link.', main: ['Start a new one', fresh] };

  const n = round.members.length;
  const me = myIndex();
  const what = upper(title || 'the round');
  const others = state.names.filter((_, i) => i !== me);

  if (round.stage === Stage.Joining) {
    if (canJoin()) {
      return {
        head: `${what} needs ${money(round.target)}. How much could you give?`,
        detail: n ? `Write your maximum on the letter. You will never pay more.\n${list(others)} ${n === 1 ? 'is' : 'are'} already in.` : 'Write your maximum on the letter. You will never pay more.',
        main: ['Seal it', seal],
        second: isHost() && ['Copy the link again', share],
      };
    }
    if (me < 0 && !full()) {
      return { head: 'The round is open. Send this link to the chat.', detail: 'Whoever has the link can take a seat, so send it only to your friends.', main: [shareWord(), share], second: ['Seal my envelope', () => { state.shared = true; render(); }] };
    }
    if (me < 0) return { head: `${people(n)} are in. Every seat is taken.`, detail: wallet.address ? 'This wallet has no envelope here.' : '', main: !wallet.address && ['Connect my wallet', pickWallet] };
    const mineWord = state.mine ? ['Take my money back', takeBack] : ['Show my number', reveal];
    const back = state.mine ? null : ['Take my money back', takeBack];
    if (full()) {
      return isHost()
        ? { head: `${people(n)}. Not one sum in sight.`, detail: 'Check the names: everyone here should be your friend.', main: ['Count without opening', count], second: mineWord, third: back }
        : { head: `${people(n)}. Not one sum in sight.`, detail: `${hostName()} opens the count.`, second: mineWord, third: back };
    }
    const left = round.seats - n;
    return {
      head: `${n} of ${round.seats} envelopes ${n === 1 ? 'is' : 'are'} in.`,
      detail: isHost() && n >= 3 ? `You can wait for ${left} more or count without them.` : `Waiting for ${left} more.`,
      main: [shareWord(), share],
      second: isHost() && (n >= 3 ? ['Count now', count] : ['Trying it alone? Add a test friend', addFriend]),
      third: mineWord,
      fourth: back,
    };
  }

  if (enough === null) return { head: 'Counting', detail: state.asked > 8 ? 'This takes longer than usual. The page keeps asking for the answer, nothing is lost.' : 'The network adds the numbers up without opening them.', busy: true };
  const { mine } = state;
  const yours = mine?.charge != null ? `\nThrough your film: you pay ${money(mine.charge)}, ${mine.charge < mine.maximum ? `you get back ${money(mine.maximum - mine.charge)}` : 'all you offered'}.` : '';
  const show = me >= 0 && !yours ? ['Show what I pay', reveal] : !wallet.address && ['Connect my wallet', pickWallet];
  if (round.stage === Stage.Settled) {
    return enough
      ? { verdict: true, head: 'It’s enough.', detail: `${what} is on. That is all anyone sees.${yours}`, main: ['Send the money', finish], second: show }
      : { verdict: true, head: 'Not enough.', detail: `Nobody learns whose sum fell short.${yours}`, main: ['Return the money', finish], second: show };
  }
  return enough
    ? { verdict: true, head: 'Paid.', detail: `${money(round.target)} went to ${same(round.recipient, wallet.address) ? 'your wallet' : short(round.recipient)}. The rest went back.${yours}`, main: show || ['Start a new round', fresh], second: ['See what the blockchain sees', explore] }
    : { verdict: true, head: 'Not enough.', detail: `Everyone got their money back. Nobody learns whose sum fell short.${yours}`, main: ['Start a new round', fresh], second: show || ['See what the blockchain sees', explore] };
}

const actions = {};
function button(id, item) {
  const node = $(`#${id}`);
  node.hidden = !item;
  actions[id] = item ? item[1] : null;
  if (item) node.textContent = item[0];
}

function render() {
  const v = view();
  page.classList.toggle('busy', Boolean(state.busy?.shuffle || v.busy));
  page.dataset.mood = state.busy?.shuffle || v.busy ? 'shut' : state.enough === null ? '' : state.enough ? 'glad' : 'away';
  $('.talk').classList.toggle('verdict', Boolean(v.verdict));
  $('#create').hidden = !v.create;
  $('#headline').hidden = Boolean(v.create);
  $('#headline').textContent = v.head ?? '';
  const detail = state.problem || v.detail || '';
  $('#detail').textContent = detail;
  $('#detail').classList.toggle('problem', Boolean(state.problem));
  $('#detail').hidden = !detail;
  if (state.problem && state.faucet) {
    const b = el('button', '', 'Get it free');
    b.type = 'button';
    b.onclick = () => $('#fees').showModal();
    $('#detail').append(' ', b, '.');
  }
  button('main', v.main);
  button('second', v.second);
  button('third', v.third);
  button('fourth', v.fourth);
  $('#note').textContent = v.note ?? '';
  $('#note').hidden = !v.note;
  const account = $('#account');
  account.hidden = !wallet.address;
  account.textContent = wallet.address ? short(wallet.address) : '';
  account.setAttribute('aria-label', `Disconnect ${wallet.name}`);
  drawBands();

  const number = state.mine && (state.mine.charge ?? state.mine.maximum);
  const strong = $('.band.you strong', host);
  const wasHidden = $('.film', page).hidden;
  $('.film', page).hidden = number == null || !strong || Boolean(state.busy);
  if (strong && number != null) print(strong, money(number));
  if (wasHidden && !$('.film', page).hidden) setTimeout(() => sheet.home(true), 650);
  else sheet?.place();
}
for (const id of ['main', 'second', 'third', 'fourth']) $(`#${id}`).addEventListener('click', () => { state.problem = ''; actions[id]?.(); });

/* Reading the round again and again, quietly */
let reading;
function refresh() {
  reading ??= read().finally(() => { reading = null; });
  return reading;
}
async function read() {
  const { link } = state;
  if (!link?.key || !net.addresses.pot) return;
  const round = await net.readRound(link.key);
  if (state.link !== link) return;
  if (round && !state.title) state.title = await openNote(link, round.note);
  if (round) state.names = await Promise.all(round.notes.map((n) => openNote(link, n)));
  state.round = round;
  if (!state.busy) render();
  if (round?.stage >= Stage.Settled && state.enough === null) {
    // Zama sees a new block a little later than we do, so the first answers may be refusals. Keep asking.
    try {
      const enough = await net.readEnough(round.enough);
      if (state.link !== link) return;
      state.enough = enough;
    } catch (e) {
      console.warn(e);
      state.asked = (state.asked ?? 0) + 1;
    }
    if (!state.busy) render();
  }
}
setInterval(() => {
  if (document.hidden || state.busy || !state.link?.key || (state.round?.stage === Stage.PaidOut && state.enough !== null)) return;
  refresh().catch((e) => console.warn(e));
}, net.local ? 1000 : 4000);

/* Plain words for what can go wrong */
const REASONS = {
  NoSeatLeft: 'The last seat has just been taken.',
  AlreadyJoined: 'This wallet already has an envelope here.',
  NotInvited: 'This link does not open the round.',
  WrongStage: 'The round has moved on.',
  OnlyHost: 'Only the person who started the round can count.',
  KeyTaken: 'This round already exists.',
};
/** Wallets like to hide the real answer of the network inside the error. */
const inside = (x) => [x.data?.message, x.data?.cause?.message, x.data?.originalError?.message].find((s) => typeof s === 'string' && s);
const bnb = (x, round) => (round(Number(x) * 1e5) / 1e5).toFixed(5);
function explain(e, cured) {
  console.error(e);
  if (isUnshared(e)) {
    state.unshared = true;
    if (!cured?.has('account')) return 'Your wallet did not share this account. Press again and choose it in the wallet window.';
  }
  let offline = !navigator.onLine;
  let hidden = '';
  let request = '';
  for (let x = e; x; x = x.cause) {
    hidden ||= inside(x);
    request ||= x.request;
    offline ||= x.name === 'HttpRequestError' || x.name === 'TimeoutError' || /failed to fetch|load failed|networkerror/i.test(x.message ?? '');
    if (x.code === 4001 || x.name === 'UserRejectedRequestError' || /user rejected|user denied/i.test(x.message ?? '')) return 'You closed the wallet window. Nothing was sent.';
    const reason = REASONS[x.data?.errorName];
    if (reason) return reason;
    if (x.name === 'InsufficientFundsError' || /insufficient funds/i.test(`${x.message} ${hidden}`)) {
      state.faucet = true;
      return x.need ? `This step needs ${bnb(x.need, Math.ceil)} test BNB for the network fee, your wallet has ${bnb(x.have, Math.floor)}.` : 'Your wallet needs a little test BNB for the network fee.';
    }
  }
  if (offline && !request) return 'That did not work. Check your connection and try again.';
  const reason = (hidden || e.details || e.shortMessage || e.message || 'nothing').split('\n')[0].slice(0, 140);
  return `That did not work. ${request ? `Your wallet answered ${request}` : 'The answer was'}: ${reason}`;
}

/** Runs one action from start to finish; `step` changes the line under the headline. */
let acting = false;
async function act(title, work, options = {}) {
  if (acting) return;
  acting = true;
  const step = (text) => { state.busy = { title, step: text, ...options }; render(); };
  state.problem = '';
  state.faucet = false;
  const cured = new Set();
  const sameAccount = async (pickFor) => {
    if (await confirmAccount(pickFor)) return true;
    state.problem = `Your wallet now uses ${short(wallet.address)}. Check the screen and press again.`;
    return false;
  };
  try {
    if (!wallet.address) { if (!(await pickWallet())) return; }
    else if (!(await sameAccount(state.unshared ? net.chain : null))) return;
    state.unshared = false;
    if ((await net.feeMoney()) === 0n) { state.faucet = true; state.problem = 'Your wallet needs a little test BNB for the network fee.'; return; }
    // Two things a wallet can get wrong before anything is sent. Each is put right once, then the work starts over.
    for (;;) {
      try {
        await work(step);
        break;
      } catch (e) {
        const illness = isUnshared(e) ? 'account' : isCutOff(e) ? 'network' : '';
        if (!illness || cured.has(illness)) throw e;
        cured.add(illness);
        console.warn(e);
        if (illness === 'account') {
          step('Let your wallet use this account on BNB testnet.');
          if (!(await sameAccount(net.chain))) return;
        } else {
          step('Your wallet cannot reach BNB testnet. Let it use a working address.');
          await offerNetwork(net.chain).catch((x) => { throw x.code === 4001 ? x : e; });
        }
      }
    }
  } catch (e) {
    state.problem = explain(e, cured);
  } finally {
    state.busy = null;
    await refresh().catch(() => {});
    acting = false;
    render();
  }
}
const CONFIRM = 'Confirm in your wallet.';
const WAITING = 'Sent. Waiting for the network.';

/* What people do */
async function create() {
  const target = Number($('#target').value);
  const title = $('#title').value.trim();
  const typed = state.recipient.trim();
  const fail = (text, field) => { state.problem = text; render(); $(field).focus(); };
  if (!target) return fail('How much do you need?', '#target');
  if (!title) return fail('What is the money for?', '#title');
  if (typed && !isAddress(typed)) return fail('That is not a wallet address. Leave it empty to use your own.', '#recipient');
  const seats = Number($('#seats').value);
  await act('Creating the round', async (step) => {
    const link = readSecret(newSecret());
    step(CONFIRM);
    await net.openRound(link, { recipient: typed || wallet.address, target, seats, title }, () => step(WAITING));
    state.link = link;
    history.pushState(null, '', `#${link.secret}`);
  });
}

async function seal() {
  const amount = $('#amount');
  const name = $('#name');
  const fail = (text, field) => { state.problem = text; render(); field.focus(); };
  if (amount.value === '') return fail('Write the most you could give.', amount);
  if (!name.value.trim()) return fail('Sign the letter, so your friends know who is in.', name);
  const dollars = Number(amount.value);
  try { localStorage.setItem('tint-name', name.value.trim()); } catch {}
  await act('Sealing your envelope', async (step) => {
    await refresh();
    if (myIndex() >= 0) return;
    // Encryption takes a few seconds: let it run while the wallet asks its questions.
    const encrypted = net.encryptAmount(dollars);
    encrypted.catch(() => {});
    let have = 0;
    if (await net.hasDollars()) {
      step('Sign in your wallet, so the site can check your test dollars. It is free.');
      have = await net.balance(() => step('Checking your test dollars.'));
    }
    const enough = have || net.TEST_DOLLARS;
    if (dollars > enough) { state.problem = `You have ${money(enough)} test dollars. Write that or less.`; return; }
    if (!have) {
      step(`First, ${money(net.TEST_DOLLARS)} free test dollars. Confirm in your wallet.`);
      await net.takeDollars(() => step(WAITING));
    }
    step('Encrypting your number in this browser.');
    const ready = await encrypted;
    step('Now the envelope itself. Confirm in your wallet.');
    await net.join(state.link, ready, name.value.trim(), () => step(WAITING));
    amount.value = '';
  });
}

const reveal = () =>
  act('Opening your envelope', async (step) => {
    step('Sign in your wallet. It is free and shows the number only to you.');
    state.mine = await net.myAmounts(state.link, () => step('Opening your number, and only yours.'));
  });

const takeBack = () =>
  act('Taking your envelope back', async (step) => {
    step(CONFIRM);
    await net.leave(state.link, () => step(WAITING));
    state.mine = null;
    state.shared = true;
  });

const TEST_FRIENDS = ['Ada', 'Bob', 'Cleo', 'Dora', 'Emil', 'Fay', 'Gus', 'Hana', 'Igor'];
const addFriend = () =>
  act('Inviting a test friend', async (step) => {
    const { round, link } = state;
    const name = TEST_FRIENDS.find((x) => !state.names.includes(`${x} (test)`)) ?? 'Test friend';
    // Somewhere between half and one and a half of an equal share. The site forgets it at once.
    const even = round.target / round.seats;
    const dollars = Math.min(net.TEST_DOLLARS, Math.max(1, Math.round(even * (0.5 + Math.random()))));
    step(`Send ${name} a little test BNB for fees. Confirm in your wallet.`);
    await net.addTestFriend(link, `${name} (test)`, dollars, {
      onSent: () => step(WAITING),
      onFunded: () => step(`${name} is sealing an envelope. You will not see the number either.`),
    });
  });

const count = () =>
  act('Counting', async (step) => {
    step(CONFIRM);
    await net.settle(state.link, () => step('The network adds the numbers up without opening them.'));
    state.mine = null;
    await refresh();
  }, { shuffle: true });

const finish = () =>
  act(state.enough ? 'Sending the money' : 'Returning the money', async (step) => {
    step(CONFIRM);
    await net.payOut(state.link, () => step(WAITING));
  });

let copied = false;
const canShare = navigator.share && matchMedia('(pointer: coarse)').matches;
const shareWord = () => (copied ? 'Copied' : canShare ? 'Send the link' : 'Copy the link');
async function share() {
  try {
    if (canShare) await navigator.share({ title: 'Tint', text: `${upper(state.title)}: seal your envelope`, url: location.href });
    else {
      await navigator.clipboard.writeText(location.href);
      copied = true;
      render();
      await wait(1600);
      copied = false;
    }
    state.shared = true;
  } catch (e) {
    if (e.name !== 'AbortError') state.problem = 'Copy the link from the address bar.';
  }
  render();
}
const explore = () => open(net.explorer(net.addresses.pot), '_blank', 'noopener');
function fresh() {
  history.pushState(null, '', location.pathname + location.search);
  follow();
}

/* Choosing a wallet */
function pickWallet() {
  const dialog = $('#wallets');
  const all = wallets();
  return new Promise((done) => {
    const finishWith = (ok) => { dialog.onclose = null; dialog.close(); done(ok); };
    const choose = async (w) => {
      try { await connect(w); finishWith(true); } catch (e) { finishWith(false); state.problem = explain(e); render(); }
    };
    if (all.length === 1) { choose(all[0]); return; }
    $('#choices').replaceChildren(
      ...all.map((w) => {
        const b = el('button', 'choice', w.info.name);
        b.type = 'button';
        b.onclick = () => choose(w);
        return b;
      }),
    );
    if (!all.length) {
      const phone = matchMedia('(pointer: coarse)').matches;
      const a = el('a', 'choice', phone ? 'Open in MetaMask' : 'Get MetaMask');
      a.href = phone ? `https://metamask.app.link/dapp/${location.href.replace(/^https?:\/\//, '')}` : 'https://metamask.io/download/';
      if (!phone) Object.assign(a, { target: '_blank', rel: 'noopener' });
      $('#choices').replaceChildren(el('p', '', phone ? 'This browser has no wallet. Open the page inside a wallet app.' : 'This browser has no wallet yet. Install one and reload the page.'), a);
    }
    dialog.onclose = () => done(false);
    dialog.showModal();
  });
}
$('#close').addEventListener('click', () => $('#wallets').close());
$('#fees-close').addEventListener('click', () => $('#fees').close());
$('#copy-address').addEventListener('click', async ({ target }) => {
  try {
    await navigator.clipboard.writeText(wallet.address);
    target.textContent = 'Copied';
    await wait(1600);
    target.textContent = 'Copy my address';
  } catch { target.textContent = wallet.address; }
});
$('#account').addEventListener('click', disconnect);
onWallet(() => { state.mine = null; if (!state.busy) render(); });

/* The page follows the secret in the address bar */
function follow() {
  const secret = location.hash.slice(1);
  Object.assign(state, { link: secret ? readSecret(secret) : null, round: undefined, title: '', names: [], shared: false, mine: null, enough: null, asked: 0, problem: '' });
  if (secret && !state.link) { state.link = { secret }; state.round = null; }
  host.replaceChildren();
  render();
  if (state.link?.key) refresh().catch((e) => { state.problem = explain(e); render(); });
}
addEventListener('hashchange', follow);
addEventListener('popstate', follow);

/* Blanks grow with what is written in them */
const fit = (field) => {
  field.parentElement.dataset.value = field.tagName === 'SELECT' ? field.value : field.value || field.placeholder;
};
function blanks() {
  $('#seats').append(...Array.from({ length: 8 }, (_, i) => new Option(i + 3, i + 3, i === 3, i === 3)));
  // Came from one of the examples on the first page
  $('#title').value = sessionStorage.getItem('tint-for') ?? $('#title').value;
  sessionStorage.removeItem('tint-for');
  for (const f of $$('.fit > *')) {
    f.addEventListener('input', () => { fit(f); state.problem &&= ''; });
    fit(f);
  }
  $('#target').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); fit(e.target); });
  $('#seats').addEventListener('change', render);
  const recipient = $('#recipient');
  recipient.addEventListener('input', () => { state.recipient = recipient.value; });
  recipient.addEventListener('focus', () => { recipient.value = state.recipient; fit(recipient); });
  recipient.addEventListener('blur', () => { if (isAddress(state.recipient)) recipient.value = short(state.recipient); fit(recipient); });
  $('#create').addEventListener('submit', (e) => { e.preventDefault(); create(); });
  host.addEventListener('input', ({ target }) => { if (target.id === 'amount') target.value = target.value.replace(/\D/g, ''); });
  host.addEventListener('keydown', (e) => { if (e.key === 'Enter' && canJoin()) seal(); });
}

async function start() {
  if (import.meta.env.MODE === 'hardhat') await import('./dev-wallet.js');
  blanks();
  follow();
  sheet = film(page);
  watch(page);
  fontsReady();
  await restore();
}
start();
