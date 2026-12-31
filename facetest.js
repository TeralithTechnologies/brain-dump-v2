// Temporary Face ID test. Replaced by the app once Face ID is confirmed.
'use strict';

const PASSKEY_KEY = 'brain-dump-v2.passkey';
const LOG_KEY = 'brain-dump-v2.testlog';
const NAME = 'brain-dump-v2';
const state = document.getElementById('state');
const out = document.getElementById('log');
let pending = null;

function log(text) {
  const time = new Date().toLocaleTimeString();
  const lines = (localStorage.getItem(LOG_KEY) || '').split('\n').filter(Boolean);
  lines.unshift(time + '  ' + text);
  localStorage.setItem(LOG_KEY, lines.slice(0, 30).join('\n'));
  out.textContent = lines.slice(0, 30).join('\n');
}

const random = () => crypto.getRandomValues(new Uint8Array(32));
const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function begin() {
  if (pending) pending.abort();
  pending = new AbortController();
  return pending.signal;
}

async function setup() {
  try {
    const cred = await navigator.credentials.create({
      signal: begin(),
      publicKey: {
        challenge: random(),
        rp: { name: NAME, id: location.hostname },
        // A fixed user id means setting up again replaces this passkey instead of adding another.
        user: { id: new TextEncoder().encode(NAME), name: NAME, displayName: NAME },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
        timeout: 60000
      }
    });
    localStorage.setItem(PASSKEY_KEY, toB64(cred.rawId));
    log('SETUP OK');
  } catch (e) {
    log('SETUP FAILED: ' + e.name + ' - ' + e.message);
  }
}

async function unlock(how) {
  const id = localStorage.getItem(PASSKEY_KEY);
  if (!id) { log('No passkey yet - tap button 1'); return; }
  try {
    const result = await navigator.credentials.get({
      signal: begin(),
      publicKey: {
        challenge: random(),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: fromB64(id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60000
      }
    });
    // Bit 2 of the flags byte means the phone checked Face ID or the passcode.
    const verified = (new Uint8Array(result.response.authenticatorData)[32] & 4) !== 0;
    state.textContent = verified ? 'UNLOCKED' : 'Locked';
    log('UNLOCK ' + (verified ? 'OK' : 'NOT VERIFIED') + ' (' + how + ')');
  } catch (e) {
    if (e.name !== 'AbortError') log('UNLOCK FAILED (' + how + '): ' + e.name);
  }
}

document.getElementById('setup').addEventListener('click', setup);
document.getElementById('unlock').addEventListener('click', () => unlock('tap'));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    state.textContent = 'Locked';
  } else if (localStorage.getItem(PASSKEY_KEY)) {
    unlock('by itself, on return');
  }
});

const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
log('Opened. Home Screen app: ' + (standalone ? 'yes' : 'NO') + ', online: ' + (navigator.onLine ? 'yes' : 'no'));

if (!window.PublicKeyCredential) {
  log('This browser has no passkey support');
} else if (localStorage.getItem(PASSKEY_KEY)) {
  unlock('by itself, on open');
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => log('Offline copy ready'))
    .catch(e => log('Offline copy failed: ' + e.message));
}
