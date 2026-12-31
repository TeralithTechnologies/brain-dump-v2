// Brain dump. Notes stay in this phone's storage and are never sent anywhere.
'use strict';

const NOTES_KEY = 'brain-dump-v2.notes';
const PASSKEY_KEY = 'brain-dump-v2.passkey';
const NAME = 'brain-dump-v2';
const SWIPE = 70; // px sideways that counts as a swipe

const $ = id => document.getElementById(id);
const app = $('app'), scroller = $('scroll'), content = $('content'), border = $('border');
const newListZone = $('new-list'), historyZone = $('to-history'), noteZone = $('to-note'), lockScreen = $('lock');

const field = document.createElement('textarea');
field.rows = 1;
field.setAttribute('aria-label', 'Item');
field.setAttribute('enterkeyhint', 'enter');

let data = { version: 1, lists: [] };
let readable = true;
let locked = true;
let view = 'note';
let editing = null; // { mode: 'write' | 'edit', listId, itemId }
let attempt = null; // the Face ID request in progress
let glowTimer;

/* ---------- storage ---------- */

function load() {
  const raw = localStorage.getItem(NOTES_KEY);
  if (raw === null) return;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.lists)) throw new Error('bad shape');
    data = parsed;
  } catch (e) {
    readable = false; // never write over notes we cannot read
    return;
  }
  // Drop items that were cleared just before the app was killed.
  for (const list of data.lists) list.items = list.items.filter(i => i.done || i.text.trim());
  data.lists = data.lists.filter(l => l.items.length);
}

function save() {
  if (!readable) return;
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(data));
  } catch (e) {
    alert('Could not save. Copy your last item somewhere safe.');
  }
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const findList = id => data.lists.find(l => l.id === id);
function findItem(id) {
  for (const list of data.lists) {
    const item = list.items.find(i => i.id === id);
    if (item) return { list, item };
  }
  return null;
}

/* ---------- drawing ---------- */

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function itemLine(item) {
  const line = element('p', 'item', item.text);
  line.dataset.item = item.id;
  swipeable(line, () => crossOff(item.id, line));
  return line;
}

function listSection(listId) {
  const section = element('section');
  if (listId) section.dataset.list = listId;
  section.append(element('div', 'more'), element('hr'));
  return section;
}

function stamp(time) {
  const date = new Date(time);
  const day = { month: 'short', day: 'numeric' };
  if (date.getFullYear() !== new Date().getFullYear()) day.year = 'numeric';
  return date.toLocaleDateString('en-US', day) + ', ' +
    date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function historyLine(item) {
  const line = element('p', item.done ? 'item done' : 'item');
  line.dataset.history = item.id;
  const meta = 'wrote ' + stamp(item.written) + (item.done ? ' · done ' + stamp(item.done) : '');
  line.append(element('span', 'text', item.text), element('span', 'meta', meta));
  if (item.done) swipeable(line, () => restore(item.id));
  return line;
}

function render() {
  const top = scroller.scrollTop;
  content.textContent = '';
  newListZone.hidden = locked || view !== 'note';
  historyZone.hidden = locked || view !== 'note';
  noteZone.hidden = locked || view !== 'history';
  lockScreen.hidden = !locked && readable;
  if (locked) return;
  if (!readable) {
    newListZone.hidden = historyZone.hidden = true;
    lockScreen.textContent = 'Your notes could not be read. Nothing has been changed.';
    return;
  }

  if (view === 'note') {
    for (const list of data.lists) {
      const open = list.items.filter(i => !i.done);
      if (!open.length) continue;
      const section = listSection(list.id);
      const more = section.firstChild;
      for (const item of open) section.insertBefore(itemLine(item), more);
      content.append(section);
    }
  } else {
    const all = data.lists.flatMap(l => l.items);
    const done = all.filter(i => i.done).sort((a, b) => b.done - a.done);
    const open = all.filter(i => !i.done).sort((a, b) => b.written - a.written);
    for (const item of done) content.append(historyLine(item));
    if (done.length && open.length) content.append(element('hr'));
    for (const item of open) content.append(historyLine(item));
  }
  scroller.scrollTop = top;
}

/* ---------- writing ---------- */

function resize() {
  field.style.height = '44px';
  field.style.height = Math.max(44, field.scrollHeight) + 'px';
}

function focusField() {
  field.focus({ preventScroll: true });
  field.setSelectionRange(field.value.length, field.value.length);
  field.scrollIntoView({ block: 'nearest' });
  fit();
}

// Must run directly inside a tap, or iOS will not open the keyboard.
function write(listId) {
  if (editing && editing.mode === 'write' && editing.listId === listId) return focusField();
  finish();
  let section = listId && content.querySelector(`[data-list="${listId}"]`);
  if (!section) {
    section = listSection(null);
    content.prepend(section);
    scroller.scrollTop = 0;
    listId = null;
  }
  editing = { mode: 'write', listId, itemId: null };
  field.value = '';
  section.insertBefore(field, section.querySelector('.more'));
  resize();
  focusField();
}

function edit(itemId) {
  finish();
  const found = findItem(itemId);
  const line = content.querySelector(`[data-item="${itemId}"]`);
  if (!found || !line) return;
  editing = { mode: 'edit', listId: found.list.id, itemId };
  field.value = found.item.text;
  line.replaceWith(field);
  resize();
  focusField();
}

// Save what is in the field right now.
function keep(text) {
  if (!editing) return;
  if (!editing.itemId) {
    if (!text.trim()) return;
    let list = editing.listId && findList(editing.listId);
    if (!list) {
      list = { id: newId(), created: Date.now(), items: [] };
      data.lists.unshift(list);
      editing.listId = list.id;
      field.parentElement.dataset.list = list.id;
    }
    const item = { id: newId(), text, written: Date.now(), done: null };
    list.items.push(item);
    editing.itemId = item.id;
  } else {
    findItem(editing.itemId).item.text = text;
  }
  save();
}

// Trim the current item, or remove it if it was emptied.
function settle() {
  const found = editing.itemId && findItem(editing.itemId);
  if (!found) return null;
  const { list, item } = found;
  item.text = item.text.trim();
  if (!item.text) {
    list.items.splice(list.items.indexOf(item), 1);
    if (!list.items.length) data.lists.splice(data.lists.indexOf(list), 1);
  }
  save();
  return item.text ? item : null;
}

function finish() {
  if (!editing) return;
  settle();
  editing = null;
  field.blur();
  field.remove();
  render();
  fit();
}

field.addEventListener('input', () => {
  if (!editing) return;
  glow();
  const lines = field.value.split('\n');
  if (lines.length === 1) {
    keep(field.value);
  } else if (editing.mode === 'edit') {
    // Return ends an edit.
    field.value = lines.map(l => l.trim()).filter(Boolean).join(' ');
    keep(field.value);
    finish();
    return;
  } else if (!field.value.trim() && !editing.itemId) {
    // Return on an empty line closes the keyboard.
    finish();
    return;
  } else {
    const rest = lines.pop();
    for (const text of lines) {
      keep(text);
      const item = settle();
      if (item) field.before(itemLine(item));
      editing.itemId = null;
    }
    field.value = rest;
    keep(rest);
  }
  resize();
  field.scrollIntoView({ block: 'nearest' });
});

field.addEventListener('blur', finish);

function glow() {
  border.classList.add('active');
  clearTimeout(glowTimer);
  glowTimer = setTimeout(() => border.classList.remove('active'), 600);
}

/* ---------- swiping ---------- */

let swiped = false;

function swipeable(line, action) {
  let start = null, sideways = false;
  const reset = () => { start = null; line.style.transform = line.style.opacity = ''; };

  line.addEventListener('pointerdown', e => {
    start = { x: e.clientX, y: e.clientY };
    sideways = swiped = false;
  });
  line.addEventListener('pointermove', e => {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!sideways) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      sideways = swiped = true;
      line.setPointerCapture(e.pointerId);
    }
    line.style.transform = `translateX(${dx}px)`;
    line.style.opacity = Math.max(0.15, 1 - Math.abs(dx) / 260);
  });
  line.addEventListener('pointerup', e => {
    if (!start) return;
    const dx = e.clientX - start.x;
    if (sideways && Math.abs(dx) >= SWIPE) {
      start = null;
      line.style.transition = 'transform .15s, opacity .15s';
      line.style.transform = `translateX(${Math.sign(dx) * 110}%)`;
      line.style.opacity = 0;
      action();
    } else {
      reset();
    }
  });
  line.addEventListener('pointercancel', reset);
}

function crossOff(itemId, line) {
  const found = findItem(itemId);
  if (!found) return;
  found.item.done = Date.now();
  save();
  // Remove only this line, so an open keyboard stays open.
  setTimeout(() => {
    const section = line.parentElement;
    line.remove();
    if (section && !section.querySelector('.item, textarea')) section.remove();
  }, 160);
}

function restore(itemId) {
  const found = findItem(itemId);
  if (!found) return;
  found.item.done = null;
  save();
  setTimeout(() => { if (!locked) render(); }, 160);
}

/* ---------- tapping ---------- */

// Keep the keyboard up while tapping around, so the layout does not jump under the finger.
app.addEventListener('mousedown', e => { if (e.target !== field) e.preventDefault(); });

newListZone.addEventListener('click', () => {
  if (editing && editing.mode === 'write' && !editing.listId) return focusField();
  finish();
  write(null);
});

historyZone.addEventListener('click', () => { finish(); view = 'history'; scroller.scrollTop = 0; render(); scroller.scrollTop = 0; });
noteZone.addEventListener('click', () => { view = 'note'; render(); scroller.scrollTop = 0; });

// A new touch is never part of the last swipe.
scroller.addEventListener('pointerdown', () => { swiped = false; }, true);

scroller.addEventListener('click', e => {
  if (locked || view !== 'note' || e.target === field) return;
  if (swiped) { swiped = false; return; }
  const line = e.target.closest('[data-item]');
  if (line) return edit(line.dataset.item);
  const section = e.target.closest('section');
  if (section && e.target.matches('.more, hr')) {
    if (section.dataset.list) return write(section.dataset.list);
    return editing ? focusField() : undefined;
  }
  if (editing) return finish();
  if (!content.querySelector('section')) write(null);
});

/* ---------- keyboard ---------- */

// reveal: bring the typing line into view. Off for viewport scrolls, so reading older lists is not undone.
function fit(reveal = true) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const open = !!editing && document.documentElement.clientHeight - viewport.height > 120;
  app.classList.toggle('keyboard', open);
  app.style.height = open ? viewport.height + 'px' : '';
  app.style.transform = open ? `translateY(${viewport.offsetTop}px)` : '';
  if (!open) window.scrollTo(0, 0);
  else if (reveal) field.scrollIntoView({ block: 'nearest' });
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => fit());
  window.visualViewport.addEventListener('scroll', () => fit(false));
}

/* ---------- Face ID ---------- */

const random = () => crypto.getRandomValues(new Uint8Array(32));
const toBase64 = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

function lockText() {
  lockScreen.textContent = localStorage.getItem(PASSKEY_KEY) ? 'tap to unlock' : 'tap to set up Face ID';
}

function lock() {
  finish();
  locked = true;
  view = 'note';
  lockText();
  render();
}

function open() {
  if (document.hidden) return;
  locked = false;
  app.classList.remove('curtain');
  render();
  scroller.scrollTop = 0;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
}

async function unlock(tapped) {
  if (!locked) return;
  const saved = localStorage.getItem(PASSKEY_KEY);
  if (!saved && !tapped) return; // creating a passkey needs a tap
  if (attempt) attempt.abort();
  const mine = attempt = new AbortController();
  try {
    if (saved) {
      const result = await navigator.credentials.get({
        signal: mine.signal,
        publicKey: {
          challenge: random(),
          rpId: location.hostname,
          allowCredentials: [{ type: 'public-key', id: fromBase64(saved), transports: ['internal'] }],
          userVerification: 'required',
          timeout: 60000
        }
      });
      // Bit 2 of the flags byte: the phone checked Face ID or the passcode.
      if (new Uint8Array(result.response.authenticatorData)[32] & 4) open();
    } else {
      const credential = await navigator.credentials.create({
        signal: mine.signal,
        publicKey: {
          challenge: random(),
          rp: { name: NAME, id: location.hostname },
          user: { id: new TextEncoder().encode(NAME), name: NAME, displayName: NAME },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
          timeout: 60000
        }
      });
      localStorage.setItem(PASSKEY_KEY, toBase64(credential.rawId));
      open();
    }
  } catch (e) {
    // Cancelled or not allowed without a tap: stay locked.
  } finally {
    if (attempt === mine) attempt = null;
  }
}

lockScreen.addEventListener('click', () => { if (locked) unlock(true); });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) lock();
  else if (!attempt) unlock(false);
});
window.addEventListener('pagehide', lock);

// Hide the notes as soon as the app loses focus, for the app switcher.
window.addEventListener('blur', () => app.classList.add('curtain'));
window.addEventListener('focus', () => app.classList.remove('curtain'));
app.addEventListener('pointerdown', () => app.classList.remove('curtain'));

/* ---------- start ---------- */

localStorage.removeItem('brain-dump-v2.testlog'); // left by the Face ID test page
load();
lockText();
render();
unlock(false);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
