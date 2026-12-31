// Sicaya test rig console. Plain script, no build step. Talks to the rig server (/rig/api/*) and, for sign in
// and log out, to the app's own API through the rig (marked X-Rig: 1 so the Calls tab can tell them apart).
'use strict';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'text') n.textContent = v;
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined) n.append(k);
  return n;
};

async function rig(path, { method = 'GET', body } = {}) {
  const r = await fetch(path, {
    method,
    headers: { 'X-Rig': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const text = await r.text();
  let json;
  try { json = text ? JSON.parse(text) : {}; } catch { json = { error: text }; }
  if (!r.ok) throw new Error(json.error || `${r.status}`);
  return json;
}

const store = {
  get: (k, d) => { try { const v = localStorage.getItem('sicaya-rig.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('sicaya-rig.' + k, JSON.stringify(v)); } catch { /* full */ } },
};

// ------------------------------------------------------------------ the frame
const frame = $('frame');
const frameBox = $('frame-box');
const stage = $('stage');
const addr = $('addr');

function frameWin() { try { return frame.contentWindow; } catch { return null; } }
function framePath() {
  try { const l = frame.contentWindow.location; return l.pathname + l.search + l.hash; } catch { return null; }
}
function go(path) {
  if (!path) return;
  let p = String(path).trim();
  try { const u = new URL(p, location.origin); if (u.origin !== location.origin) { alert('Only addresses of this app can open in the frame.'); return; } p = u.pathname + u.search + u.hash; } catch { return; }
  if (!p.startsWith('/')) p = '/' + p;
  if (p === '/rig' || p.startsWith('/rig/')) { alert('The console cannot open inside its own frame.'); return; }
  hideReference();
  frame.contentWindow.location.href = p;
}
let lastPath = null;
setInterval(() => {
  const p = framePath();
  if (p === null || p === lastPath || p === 'about:blank') return;
  lastPath = p;
  if (document.activeElement !== addr) addr.value = p;
  $('newtab').href = p;
}, 250);
$('addr-form').addEventListener('submit', (e) => { e.preventDefault(); go(addr.value); addr.blur(); });
addr.addEventListener('keydown', (e) => { if (e.key === 'Escape') { addr.value = lastPath ?? ''; addr.blur(); } });
$('back').onclick = () => frameWin()?.history.back();
$('forward').onclick = () => frameWin()?.history.forward();
$('reload').onclick = () => frameWin()?.location.reload();

// Sizes
const SIZES = [
  { id: 'fit', label: 'Fit' },
  { id: '1440', label: '1440 x 900', w: 1440, h: 900 },
  { id: '1280', label: '1280', w: 1280, h: 800 },
  { id: '1024', label: '1024', w: 1024, h: 768 },
  { id: '768', label: '768', w: 768, h: 1024 },
  { id: '390', label: '390', w: 390, h: 844 },
];
let size = store.get('size', 'fit');
function renderSizes() {
  $('sizes').replaceChildren(...SIZES.map((s) => el('button', {
    type: 'button', class: s.id === size ? 'on' : '', 'aria-pressed': String(s.id === size), 'data-size': s.id,
    title: s.w ? `${s.w} x ${s.h} px` : 'The frame fills the space at true size',
    onclick: () => { size = s.id; store.set('size', size); renderSizes(); layout(); },
  }, s.label)));
}
function layout() {
  const sw = stage.clientWidth, sh = stage.clientHeight;
  const s = SIZES.find((x) => x.id === size) ?? SIZES[0];
  let w, h, scale = 1;
  if (!s.w) { w = sw; h = sh; }
  else { w = s.w; h = s.h; scale = Math.min(1, sw / w, sh / h); }
  frameBox.style.width = w + 'px';
  frameBox.style.height = h + 'px';
  frameBox.style.transform = scale < 1 ? `scale(${scale})` : '';
  const left = Math.max(0, (sw - w * scale) / 2);
  frameBox.style.left = (s.w ? left : 0) + 'px';
  frameBox.style.top = '0px';
  $('scale').textContent = scale < 1 ? `Scaled to ${Math.round(scale * 100)} % to fit` : 'True size';
  $('frame-size').textContent = `${Math.round(w)} x ${Math.round(h)}`;
  frameBox.dataset.scale = String(scale);
}
new ResizeObserver(layout).observe(stage);
renderSizes();

// Fold the panel
const panel = $('panel');
function setFold(folded) {
  panel.hidden = folded;
  $('fold').textContent = folded ? 'Show the panel' : 'Fold the panel';
  store.set('folded', folded);
  layout();
}
$('fold').onclick = () => setFold(!panel.hidden);
setFold(store.get('folded', false));

// ------------------------------------------------------------------ tabs
let tab = store.get('tab', 'journey');
function showTab(name) {
  tab = name;
  store.set('tab', name);
  for (const b of document.querySelectorAll('.tabs [role=tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const t of document.querySelectorAll('.tab')) t.hidden = t.id !== 'tab-' + name;
  if (name === 'calls') renderCalls();
  if (name === 'tests') pollTests();
  if (name === 'report') renderReport();
}
for (const b of document.querySelectorAll('.tabs [role=tab]')) b.onclick = () => showTab(b.dataset.tab);
showTab(tab);

// ------------------------------------------------------------------ reference view
function showReference(cp) {
  $('ref-title').textContent = `Reference ${cp.id}: ${cp.title} (${cp.shot}, 1440 x 900)`;
  $('ref-img').src = '/rig/reference/' + encodeURIComponent(cp.shot);
  $('ref-img').alt = `Reference screenshot ${cp.shot}`;
  $('ref-view').hidden = false;
}
function hideReference() { $('ref-view').hidden = true; }
$('ref-close').onclick = hideReference;
$('ref-actual').onchange = (e) => document.querySelector('.ref-img').classList.toggle('actual', e.target.checked);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('ref-view').hidden) hideReference(); });

// ------------------------------------------------------------------ journey and marks
let journey = null;
let marks = { session: { marks: {} }, totals: {} };
const WORD = { pass: 'Pass', fail: 'Fail', skip: 'Skip' };

async function loadJourney() {
  journey = await rig('/rig/api/journey');
  marks = await rig('/rig/api/marks');
  renderJourney();
}
function setMarks(m) { marks = m; renderCount(); if (tab === 'report') renderReport(); }
function renderCount() {
  const t = marks.totals;
  $('count').textContent = `${t.total - t.none} of ${t.total} marked (Pass ${t.pass}, Fail ${t.fail}, Skip ${t.skip})`;
  $('session-line').textContent = `Test session started ${new Date(marks.session.startedAt).toLocaleString('en-GB')}. Marks are kept by the rig server.`;
}
function renderJourney() {
  renderCount();
  const box = $('journey');
  box.replaceChildren(...journey.steps.map((s) => el('section', { class: 'step', 'aria-label': `Step ${s.letter}` },
    el('h3', { text: `${s.letter}. ${s.title}` }),
    ...s.checkpoints.map(renderCheckpoint))));
}
function renderCheckpoint(cp) {
  const m = marks.session.marks[cp.id] ?? {};
  const note = el('textarea', { rows: '1', placeholder: 'Note (what is wrong, what you saw)', 'aria-label': `Note for checkpoint ${cp.id}` });
  note.value = m.note ?? '';
  const card = el('div', { class: 'cp ' + (m.mark ?? ''), id: 'cp-' + cp.id, 'data-id': cp.id });
  const save = async (mark) => {
    const cur = marks.session.marks[cp.id] ?? {};
    const next = mark === undefined ? cur.mark ?? null : mark;
    try {
      const r = await rig('/rig/api/marks', { method: 'POST', body: { id: cp.id, mark: next, note: note.value } });
      setMarks(r);
      const now = r.session.marks[cp.id] ?? {};
      card.className = 'cp ' + (now.mark ?? '');
      for (const b of card.querySelectorAll('.mark')) { const on = b.dataset.mark === now.mark; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    } catch (e) { alert('The mark was not kept: ' + e.message); }
  };
  let timer;
  note.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => save(undefined), 600); });
  note.addEventListener('change', () => { clearTimeout(timer); save(undefined); });
  card.append(
    el('div', { class: 'cp-head' }, el('span', { class: 'num', text: cp.id }), el('span', { class: 'title', text: cp.title })),
    el('p', {}, el('span', { class: 'lbl', text: 'Do: ' }), cp.do),
    el('p', {}, el('span', { class: 'lbl', text: 'See: ' }), cp.see),
    el('div', { class: 'cp-actions' },
      cp.go ? el('button', { type: 'button', class: 'go', title: cp.go, onclick: () => go(cp.go) }, 'Go') : null,
      el('button', { type: 'button', class: 'ref', onclick: () => showReference(cp) }, 'Reference'),
      el('span', { class: 'grow' }),
      ...['pass', 'fail', 'skip'].map((k) => el('button', {
        type: 'button', class: 'mark ' + k + (m.mark === k ? ' on' : ''), 'data-mark': k, 'aria-pressed': String(m.mark === k),
        onclick: () => save((marks.session.marks[cp.id]?.mark === k) ? null : k),
      }, WORD[k]))),
    note);
  return card;
}
$('new-session').onclick = async () => {
  if (!confirm('File the current test session and start a new one with no marks?')) return;
  const r = await rig('/rig/api/marks/new-session', { method: 'POST' });
  setMarks(r);
  renderJourney();
  $('session-line').textContent = `The last session was filed as rig/results/${r.filed}. A new session started.`;
};

// ------------------------------------------------------------------ state
let state = null;
async function pollState() {
  try {
    state = await rig('/rig/api/state');
    renderState();
  } catch {
    $('app-status').textContent = 'The rig server does not answer.';
  }
}
function renderState() {
  const s = state;
  $('app-status').textContent = `App: ${s.app.state}, built ${new Date(s.app.builtAt).toLocaleString('en-GB')}`;
  const bar = $('fault-bar');
  if (s.faultsOn.length) { bar.hidden = false; bar.textContent = 'Fault switched on: ' + s.faultsOn.join('; ') + '. What the app shows now may be the fault, not a defect.'; }
  else bar.hidden = true;
  const facts = [
    ['Signed in', s.user ? `${s.user.name} (${s.user.email})` : 'Signed out'],
    ['Companies started', s.companies ? `${s.companies.started.length} of ${s.companies.total}: ${s.companies.started.join(', ') || 'none'}` : 'Sign in to see'],
    ['Runs', s.runs === null ? 'Sign in to see' : String(s.runs)],
    ['Back end', `${s.app.state}, started ${s.app.startedAt ? new Date(s.app.startedAt).toLocaleTimeString('en-GB') : '-'}`],
  ];
  $('state-facts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));
  if (!$('presets').childElementCount) {
    $('presets').replaceChildren(...s.presets.map((p) => el('button', { type: 'button', 'data-preset': p.id, onclick: (e) => runPreset(p, e.currentTarget) }, p.label)));
  }
  $('test-port').textContent = s.rig.testPort;
  if (s.faults) {
    if (document.activeElement !== $('delay')) $('delay').value = s.faults.delayMs;
  }
}
function stateMsg(t) { $('state-msg').textContent = t; }
async function busy(btn, label, fn) {
  const all = document.querySelectorAll('#tab-state button');
  all.forEach((b) => (b.disabled = true));
  btn?.classList.add('busy');
  stateMsg(label);
  try { await fn(); } catch (e) { stateMsg('Failed: ' + e.message); return; } finally { all.forEach((b) => (b.disabled = false)); btn?.classList.remove('busy'); pollState(); }
}
async function runPreset(p, btn) {
  await busy(btn, `Putting the app in this state: ${p.label} ...`, async () => {
    const r = await rig('/rig/api/presets/' + p.id, { method: 'POST' });
    go(r.go);
    stateMsg(`Done: ${p.label}. The frame is on ${r.go}.`);
  });
}
$('sign-in').onclick = (e) => busy(e.currentTarget, 'Signing in ...', async () => {
  await rig('/api/session/demo', { method: 'POST' });
  go('/companies');
  stateMsg('Signed in as the demo account.');
});
$('log-out').onclick = (e) => busy(e.currentTarget, 'Logging out ...', async () => {
  await rig('/api/session', { method: 'DELETE' });
  go('/sign-in');
  stateMsg('Logged out.');
});
$('reset').onclick = (e) => busy(e.currentTarget, 'Resetting the data ...', async () => {
  await rig('/rig/api/reset', { method: 'POST' });
  frameWin()?.location.reload();
  stateMsg('The data is back to the seed. Sessions stay.');
});
$('restart').onclick = (e) => busy(e.currentTarget, 'Restarting the back end ...', async () => {
  await rig('/rig/api/restart', { method: 'POST' });
  go('/');
  stateMsg('The back end was restarted: sessions are gone; the data is kept (Reset the data clears it).');
});

// ------------------------------------------------------------------ calls
let calls = [];
let lastCall = 0;
let selected = null;
async function pollCalls() {
  try {
    const r = await rig('/rig/api/calls?since=' + lastCall);
    if (r.last < lastCall) { calls = []; }
    lastCall = r.last;
    if (r.calls.length) { calls.push(...r.calls); if (calls.length > 500) calls = calls.slice(-500); if (tab === 'calls') renderCalls(); }
  } catch { /* rig down */ }
}
const isErr = (c) => c.status >= 400 || (c.real && c.real >= 400);
function renderCalls() {
  const onlyErr = $('only-errors').checked, hideRig = $('hide-rig').checked;
  const rows = calls.filter((c) => (!onlyErr || isErr(c)) && (!hideRig || !c.byRig)).slice(-300).reverse();
  $('calls').replaceChildren(...rows.map((c) => el('tr', {
    class: (isErr(c) ? 'err ' : '') + (selected === c.id ? 'sel' : ''), 'data-id': c.id, onclick: () => { selected = c.id; renderCalls(); renderDetail(c); },
  },
  el('td', { text: new Date(c.at).toLocaleTimeString('en-GB') }),
  el('td', { class: 'path' }, `${c.method} ${c.path}`, c.byRig ? el('span', { class: 'tag rig', text: 'console' }) : null, c.fault ? el('span', { class: 'tag fault', text: 'fault: ' + c.fault }) : null),
  el('td', { class: 'status', text: c.real ? `${c.status} (${c.real} quiet)` : String(c.status) }),
  el('td', { class: 'n', text: String(c.ms) }))));
  if (!rows.length) $('calls').append(el('tr', {}, el('td', { colspan: '4', class: 'small', text: 'No calls yet.' })));
}
function renderDetail(c) {
  const d = $('call-detail');
  d.hidden = false;
  const fmt = (v) => (v === undefined ? '(not JSON, empty, or over 64 KB)' : JSON.stringify(v, null, 2));
  d.replaceChildren(
    el('div', { class: 'row' }, el('strong', { text: `${c.method} ${c.path}` }), el('span', { class: 'grow' }), el('button', { type: 'button', onclick: () => { d.hidden = true; selected = null; renderCalls(); } }, 'Close')),
    el('p', { class: 'small', text: `${new Date(c.at).toLocaleTimeString('en-GB')}, status ${c.status}${c.real ? ` (real ${c.real}, a quiet read)` : ''}, ${c.ms} ms, ${c.size} bytes${c.byRig ? ', made by the console' : ''}${c.fault ? ', fault: ' + c.fault : ''}` }),
    el('strong', { text: 'Request' }), el('pre', { text: fmt(c.reqBody) }),
    el('strong', { text: 'Answer' }), el('pre', { text: fmt(c.resBody) }));
}
$('only-errors').onchange = renderCalls;
$('hide-rig').onchange = renderCalls;
$('clear-calls').onclick = async () => { await rig('/rig/api/calls', { method: 'DELETE' }); calls = []; $('call-detail').hidden = true; renderCalls(); };

// ------------------------------------------------------------------ faults
async function fault(body) { const r = await rig('/rig/api/faults', { method: 'POST', body }); state && (state.faults = r.faults, state.faultsOn = r.faultsOn, renderState()); }
$('delay-set').onclick = () => fault({ delayMs: Number($('delay').value) || 0 });
$('delay-off').onclick = () => { $('delay').value = 0; fault({ delayMs: 0 }); };
$('fail-next').onclick = () => fault({ failNext: true });
$('fail-next-off').onclick = () => fault({ failNext: false });
$('match-set').onclick = () => { if (!$('match-text').value.trim()) { alert('Type a part of a path, for example /runs'); return; } fault({ failMatch: { text: $('match-text').value, status: Number($('match-status').value) } }); };
$('match-off').onclick = () => fault({ failMatch: null });
$('end-session').onclick = () => fault({ endSession: true });
$('end-session-off').onclick = () => fault({ endSession: false });
$('faults-all-off').onclick = () => fault({ delayMs: 0, failNext: false, failMatch: null, endSession: false });

// ------------------------------------------------------------------ tests
let testLen = 0;
let testTimer = null;
async function pollTests() {
  clearTimeout(testTimer);
  try {
    const r = await rig('/rig/api/tests?from=' + testLen);
    if (r.length < testLen) { testLen = 0; $('test-output').textContent = ''; return pollTests(); }
    if (r.output) { const out = $('test-output'); const atEnd = out.scrollTop + out.clientHeight >= out.scrollHeight - 20; out.textContent += r.output; if (atEnd) out.scrollTop = out.scrollHeight; }
    testLen = r.length;
    $('run-journey').disabled = $('run-all').disabled = r.running;
    const res = $('test-result');
    if (r.running) { res.className = 'result'; res.textContent = `Running ${r.kind === 'all' ? 'all the tests' : 'the journey test'}, started ${new Date(r.startedAt).toLocaleTimeString('en-GB')} ...`; }
    else if (r.result) { res.className = 'result ' + (r.result.ok ? 'ok' : 'bad'); res.textContent = `${r.result.kind === 'all' ? 'All the tests' : 'The journey test'}, ended ${new Date(r.result.endedAt).toLocaleTimeString('en-GB')}: ${r.result.line}`; }
    else { res.className = 'result'; res.textContent = 'No test has been run yet.'; }
    if (r.running) testTimer = setTimeout(pollTests, 1000);
  } catch { testTimer = setTimeout(pollTests, 3000); }
}
async function runTests(kind) {
  try {
    await rig('/rig/api/tests', { method: 'POST', body: { kind } });
    testLen = 0; $('test-output').textContent = '';
    pollTests();
  } catch (e) { alert(e.message); }
}
$('run-journey').onclick = () => runTests('journey');
$('run-all').onclick = () => runTests('all');

// ------------------------------------------------------------------ report
function renderReport() {
  if (!journey) return;
  const t = marks.totals;
  $('report-totals').replaceChildren(...[['Passed', t.pass], ['Failed', t.fail], ['Skipped', t.skip], ['Not marked', t.none], ['Checkpoints', t.total]].flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: String(v) })]));
  const failed = journey.steps.flatMap((s) => s.checkpoints).filter((c) => marks.session.marks[c.id]?.mark === 'fail');
  $('report-failed').replaceChildren(...(failed.length ? failed.map((c) => el('li', {}, el('strong', { text: `${c.id} ${c.title}: ` }), marks.session.marks[c.id].note || 'no note')) : [el('li', { class: 'small', text: 'None.' })]));
  if (!$('tester').value && marks.session.tester) $('tester').value = marks.session.tester;
}
$('save-report').onclick = async () => {
  try {
    const r = await rig('/rig/api/report', { method: 'POST', body: { tester: $('tester').value } });
    $('report-msg').replaceChildren(`Saved as rig/results/${r.file}. `, el('a', { href: r.url, download: r.file, id: 'report-link' }, 'Download it'));
    $('report-link').click();
  } catch (e) { $('report-msg').textContent = 'Not saved: ' + e.message; }
};

// ------------------------------------------------------------------ start
loadJourney().catch((e) => { $('journey').textContent = 'The journey could not be loaded: ' + e.message; });
pollState();
setInterval(pollState, 1500);
pollCalls();
setInterval(pollCalls, 1000);
pollTests();
