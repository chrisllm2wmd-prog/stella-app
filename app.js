/* Stella app: weight, walks, food, family sync. */
(() => {
'use strict';

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const DAY = 86400000;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtDate = ts => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const fmtTime = ts => new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const startOfDay = (ts = Date.now()) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const weekStart = ts => { const d = new Date(startOfDay(ts)); const dow = (d.getDay() + 6) % 7; return d.getTime() - dow * DAY; };
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }
const pick = a => a[Math.floor(Math.random() * a.length)];
const QUIPS = {
  weight: ['Weigh-in logged. At ease, recruit.', 'Recorded. The scales have been debriefed.', 'Logged. No snacks were harmed in this weigh-in.'],
  meal: ['Rations issued. 🥣', 'Chow logged. Inhalation speed: record-breaking.', 'Rations dispatched. She asks about seconds. Request denied.'],
  walk: ['Squirrels: 0. Stella: 1.', 'Sniffs logged: countless.', 'Outstanding work, soldier.'],
  bath: ['🛁 Operation Suds complete. Stink neutralised.', '🛁 Bath logged. She will now roll in something immediately.', '🛁 Clean dog secured. Expect sulking for 20 minutes.'],
  photo: ['Recon photo filed 📷', 'Evidence of cuteness logged 📷', 'Photo classified: Top Adorable 📷'],
};
const ORDERS = [
  'Sniff everything. Trust no squirrel.', 'Nap in the sunbeam until relieved.',
  'Provide emotional support to any sad human. Then demand a biscuit.', 'Guard the sofa. It is yours now.',
  'Snoring at 0300 hours is authorised.', 'Report any suspicious postmen immediately. Loudly.',
  'Sit. Stay. Be adorable. Repeat.', 'Zoomies authorised between 1900 and 1930 hours only.',
  'Maintain bat-ear surveillance at all times.', 'Lean on the nearest human. That is an order.',
  'The bath is not a punishment. It is a mission.', 'Stealth farts are classified. Deny everything.',
  'Hold the line at the kitchen door during dinner.', 'Supervise all sandwich construction from close range.',
];
function agoText(ts) { const d = Math.floor((startOfDay() - startOfDay(ts)) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; }

// ---------- state ----------
// Her food: James Wellbeloved lamb kibble (364 kcal/100 g) + steamed lamb wet topper (191 kcal/100 g), topper ~10-15% of the bowl by weight.
const DEFAULTS = { kcal: 364, topperKcal: 191, topperPct: 12, meals: 2, factor: 1.8, target: '', birth: '2025-10-01' };
let settings = Object.assign({}, DEFAULTS, load('stella.settings', {}));
let entries = load('stella.entries', {});           // id -> entry
let me = load('stella.name', '');
let meId = load('stella.meId', '');
let members = load('stella.members', {});        // the unit: id -> { id, name, photo, ts }
let dogPhoto = load('stella.dogPhoto', '');      // Stella's ID photo (data URL), '' = the default
let fb = null;                                     // { db, famRef } when connected
let photos = {};                                   // id -> { id, ts, by, caption, walkId, lat, lng, thumb }
let photoFilter = 'all';
let modalMap = null;

const RETURNING = load('stella.seedv', 0) > 0;   // has this phone opened the app before?
// Known weigh-ins, added once per phone (fixed ids, so phones never duplicate them).
if (load('stella.seedv', 0) < 3) {
  [['seed-2026-11-25', 10.3, new Date(2026, 10, 25, 9), "Stella's card"],
   ['seed-2026-12-01', 11.3, new Date(2026, 11, 1, 9), 'Family']].forEach(([id, kg, d, by]) => {
    if (!entries[id]) entries[id] = { id, type: 'weight', kg, ts: d.getTime(), by };
  });
  if (!entries['seed-bath-2026-11-27']) entries['seed-bath-2026-11-27'] = { id: 'seed-bath-2026-11-27', type: 'bath', ts: new Date(2026, 10, 27, 18).getTime(), by: 'Family' };
  save('stella.entries', entries); save('stella.seedv', 3);
}

const list = type => Object.values(entries).filter(e => e.type === type).sort((a, b) => b.ts - a.ts);

// Firestore can't store arrays inside arrays, so routes ([[lat, lng], …]) travel as a "lat,lng;lat,lng" string.
function toRemote(e) {
  if (!Array.isArray(e.route)) return e;
  const r = Object.assign({}, e, { routeStr: e.route.map(p => p.join(',')).join(';') });
  delete r.route; return r;
}
function fromRemote(e) {
  if (typeof e.routeStr !== 'string') return e;
  const r = Object.assign({}, e, { route: e.routeStr ? e.routeStr.split(';').map(s => s.split(',').map(Number)) : [] });
  delete r.routeStr; return r;
}
function pushEntry(e) {
  // Never let a sync problem stop the phone from saving: local first, then try the family copy.
  if (!fb) return;
  try { fb.famRef.collection('entries').doc(e.id).set(toRemote(e)).catch(err => toast('Sync failed: ' + err.message)); }
  catch (err) { toast('Sync failed: ' + err.message); }
}
function addEntry(e) {
  e.id = e.id || uid(); e.by = e.by || me || 'Someone'; if (!e.byId && meId && e.by === me) e.byId = meId;
  entries[e.id] = e; save('stella.entries', entries);
  try { render(); } catch (err) { console.error(err); }
  pushEntry(e);
}
function delEntry(id) {
  if (!confirm('Delete this entry?')) return;
  delete entries[id]; save('stella.entries', entries); render();
  if (fb) fb.famRef.collection('entries').doc(id).delete().catch(() => {});
}
function saveSettings() {
  save('stella.settings', settings); render();
  if (fb) fb.famRef.set({ settings }, { merge: true }).catch(() => {});
}

// ---------- food maths ----------
function currentKg() { const w = list('weight')[0]; return w ? w.kg : 10.3; }
function foodPlan() {
  const now = currentKg(), target = parseFloat(settings.target);
  // Vets feed an overweight dog for her ideal weight, not her current one.
  const useTarget = target > 0 && now > target;
  const kg = useTarget ? target : now;
  const rer = 70 * Math.pow(kg, 0.75);               // resting energy requirement
  const mer = rer * Number(settings.factor);          // daily energy requirement
  // The bowl is a mix by weight: (100 - p)% kibble + p% topper, so work out the mix's calories per 100 g.
  const p = Math.min(50, Math.max(0, Number(settings.topperPct) || 0)) / 100;
  const mixKcal = (1 - p) * Number(settings.kcal) + p * (Number(settings.topperKcal) || 0);
  const grams = mer / mixKcal * 100;
  const meals = Number(settings.meals) || 1;
  return { kg, now, useTarget, rer, mer, grams, p, mixKcal, dry: grams * (1 - p), topper: grams * p,
    perMeal: grams / meals, dryMeal: grams * (1 - p) / meals, topperMeal: grams * p / meals };
}

// ---------- tabs ----------
let lastTab = 'home';
function showTab(name) {
  const cur = document.querySelector('.tab.active')?.id.slice(4);
  if (name === 'help' && cur !== 'help') lastTab = cur || 'home';
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  window.scrollTo(0, 0);
  if (name === 'walks' && walk && walk.mode !== 'timer') setTimeout(() => { initMap(); map && map.invalidateSize(); }, 50);
  render();
}
function openHelp(section) {
  showTab('help');
  const d = $('help-' + section); if (!d) return;
  d.open = true; d.classList.add('flash'); setTimeout(() => d.classList.remove('flash'), 1500);
  setTimeout(() => d.scrollIntoView({ block: 'start' }), 30);
}
// One click handler for buttons that move around the app.
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-gor],[data-did],[data-tab],[data-go],[data-help],[data-back],[data-go-settings],[data-photo],[data-walk],[data-route],[data-phf]');
  if (!t || ev.target.closest('button.del, a[target]')) return;
  if (t.dataset.gor) return beginWalk(t.dataset.gor, 'timer');
  if (t.dataset.did) return openLogRoute(t.dataset.did);
  if (t.dataset.route) return openRoute(t.dataset.route);
  if (t.tagName === 'A') ev.preventDefault();
  if (t.dataset.tab) showTab(t.dataset.tab);
  else if (t.dataset.go) { closeModal(); showTab(t.dataset.go); }
  else if (t.dataset.help) { closeModal(); openHelp(t.dataset.help); }
  else if (t.hasAttribute('data-back')) showTab(lastTab);
  else if (t.hasAttribute('data-go-settings')) { showTab('settings'); setTimeout(() => $('sName').focus(), 100); }
  else if (t.dataset.photo) openPhoto(t.dataset.photo);
  else if (t.dataset.walk) openWalk(t.dataset.walk);
  else if (t.dataset.phf) { photoFilter = t.dataset.phf; document.querySelectorAll('[data-phf]').forEach(c => c.classList.toggle('active', c === t)); renderPhotos(); }
});
$('welcomeHide').onclick = () => { save('stella.welcomeHidden', true); render(); };

// ---------- charts ----------
const charts = {};
const chartFont = { family: 'Barlow, system-ui', size: 11 };
function drawChart(id, config) {
  if (typeof Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart($(id), config);
}

function renderWeightChart() {
  const ws = list('weight').slice().reverse();
  const byWeek = new Map();
  ws.forEach(w => { const k = weekStart(w.ts); (byWeek.get(k) || byWeek.set(k, []).get(k)).push(w.kg); });
  const keys = [...byWeek.keys()].sort((a, b) => a - b).slice(-26);
  const data = keys.map(k => +(byWeek.get(k).reduce((a, b) => a + b, 0) / byWeek.get(k).length).toFixed(2));
  const datasets = [{ label: 'Weight (kg)', data, borderColor: '#4b5320', backgroundColor: 'rgba(232,100,27,.15)',
    fill: true, tension: .3, pointRadius: 5, pointBackgroundColor: '#4b5320' }];
  if (settings.target) datasets.push({ label: 'Target', data: keys.map(() => Number(settings.target)),
    borderColor: '#e8641b', borderDash: [6, 4], pointRadius: 0, fill: false });
  drawChart('wChart', { type: 'line', data: { labels: keys.map(k => 'w/c ' + fmtDate(k)), datasets },
    options: { maintainAspectRatio: false, plugins: { legend: { display: !!settings.target, labels: { font: chartFont } } },
      scales: { y: { ticks: { font: chartFont, callback: v => v + ' kg' }, suggestedMin: Math.min(...data, 9) - .5, suggestedMax: Math.max(...data, 11) + .5 },
        x: { ticks: { font: chartFont } } } } });

  let trend = '';
  if (data.length >= 2) {
    const diff = data[data.length - 1] - data[data.length - 2];
    trend = Math.abs(diff) < 0.05 ? 'Steady since last week 👍' :
      `${diff > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(diff).toFixed(2)} kg since last week.`;
    if (settings.target) {
      const gap = data[data.length - 1] - Number(settings.target);
      if (Math.abs(gap) >= 0.1) trend += ` ${Math.abs(gap).toFixed(1)} kg ${gap > 0 ? 'above' : 'below'} target.`;
    }
  } else trend = 'Weigh her once a week and the graph will build up here.';
  $('wTrend').textContent = trend;
}

function renderWalkChart() {
  const walks = list('walk'); const now = weekStart(Date.now());
  const keys = Array.from({ length: 8 }, (_, i) => now - (7 - i) * 7 * DAY);
  const mins = keys.map(k => walks.filter(w => weekStart(w.ts) === k).reduce((a, w) => a + w.minutes, 0));
  drawChart('walkChart', { type: 'bar', data: { labels: keys.map(fmtDate),
    datasets: [{ label: 'Minutes', data: mins, backgroundColor: keys.map((k, i) => i === 7 ? '#4b5320' : '#a59f7a'), borderRadius: 6 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { font: chartFont } }, x: { ticks: { font: chartFont } } } } });
}

// ---------- render ----------
function li(e, text, extra = '') {
  return `<li>${avatarHtml(e)}<span class="what">${text}<span class="who">${fmtDate(e.ts)} · ${fmtTime(e.ts)} · ${esc(e.by)}</span></span>${extra}<button class="del" data-del="${esc(e.id)}" aria-label="Delete">✕</button></li>`;
}
function mapsLink(route) {
  if (!route || route.length < 2) return '';
  const p = ([a, b]) => `${a},${b}`;
  const n = Math.min(8, route.length - 2);
  const wps = Array.from({ length: n }, (_, i) => route[Math.round((i + 1) * (route.length - 1) / (n + 1))]).map(p).join('|');
  const url = `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${p(route[0])}&destination=${p(route[route.length - 1])}` + (wps ? `&waypoints=${encodeURIComponent(wps)}` : '');
  return `<a href="${url}" target="_blank" rel="noopener">Google Maps ↗</a>`;
}
const routeOf = w => w.routeId && entries[w.routeId]?.type === 'route' ? entries[w.routeId] : null;
function walkText(w) {
  const r = routeOf(w);
  return `🦮 ${r ? `<span class="tag star">⭐ ${esc(r.name)}</span> ` : ''}<b>${w.minutes} min</b>${w.km ? ` · ${w.km.toFixed(2)} km` : ''}${w.source === 'google' ? '<span class="tag">from Google</span>' : ''}`;
}
// A walk "is" a named walk if it starts and ends near the same places and is about as long.
function matchRoute(w) {
  if (!w.route || w.route.length < 2) return null;
  const a = w.route[0], b = w.route[w.route.length - 1];
  return list('route').find(r => r.route && r.route.length > 1 &&
    haversine(r.route[0], a) < 0.2 && haversine(r.route[r.route.length - 1], b) < 0.2 &&
    Math.abs((r.km || 0) - (w.km || 0)) <= Math.max(0.4, (r.km || 0) * 0.25)) || null;
}
function routeStats(r) {
  const done = list('walk').filter(w => w.routeId === r.id);
  const usual = done.length ? Math.round(done.reduce((a, w) => a + w.minutes, 0) / done.length) : r.minutes;
  return { done, usual, last: done[0] };
}

function render() {
  const weights = list('weight'), walks = list('walk'), meals = list('meal');
  const plan = foodPlan();
  const lastW = weights[0];
  const overdue = !lastW || Date.now() - lastW.ts > 7 * DAY;

  // home
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const steps = [installed, !!(me && members[meId] && members[meId].photo), !!load('stella.fb', null)];
  ['wsInstall', 'wsName', 'wsShare'].forEach((id, i) => $(id).classList.toggle('done', steps[i]));
  $('welcome').classList.toggle('hidden', load('stella.welcomeHidden', false) || steps.every(Boolean));
  $('reminderBanner').classList.toggle('hidden', !overdue);
  renderStink(); renderChonk();
  const b = settings.birth ? new Date(settings.birth) : null;
  if (b) { const m = (new Date().getFullYear() - b.getFullYear()) * 12 + new Date().getMonth() - b.getMonth(); $('idAge').textContent = m < 24 ? `${m} months` : `${Math.floor(m / 12)} years`; }
  $('orders').textContent = ORDERS[Math.floor(startOfDay() / DAY) % ORDERS.length];
  $('hWeight').textContent = lastW ? lastW.kg.toFixed(1) + ' kg' : '–';
  $('hWeightAgo').textContent = lastW ? agoText(lastW.ts) : 'not weighed yet';
  const wk = walks.filter(w => w.ts >= weekStart(Date.now()));
  $('hWalk').textContent = wk.reduce((a, w) => a + w.minutes, 0) + ' min';
  $('hWalkKm').textContent = `${wk.length} walk${wk.length === 1 ? '' : 's'} · ${wk.reduce((a, w) => a + (w.km || 0), 0).toFixed(1)} km`;
  const eaten = meals.filter(m => m.ts >= startOfDay()).reduce((a, m) => a + m.grams, 0);
  const target = Math.round(plan.grams);
  $('hFoodEaten').textContent = eaten + ' g';
  $('hFoodTarget').textContent = target;
  const left = target - eaten;
  $('hFoodLeft').textContent = left > 0 ? `${left} g left today` : left === 0 ? 'All fed! ✔' : `${-left} g over`;
  const ring = $('hRing');
  ring.style.strokeDashoffset = 314.16 * (1 - Math.min(eaten / target, 1));
  ring.classList.toggle('over', left < 0);
  const recent = Object.values(entries).filter(e => e.type !== 'route' && e.type !== 'train').sort((a, b) => b.ts - a.ts).slice(0, 6);
  $('hRecent').innerHTML = recent.map(e =>
    e.type === 'weight' ? li(e, `⚖️ Weighed <b>${e.kg.toFixed(1)} kg</b>`) :
    e.type === 'walk' ? li(e, walkText(e)) : e.type === 'bath' ? li(e, '🛁 <b>Bath</b>: Operation Suds complete') : e.type === 'session' ? sessLi(e) : li(e, `🥣 Ate <b>${e.grams} g</b>`)).join('') || '<li>Nothing yet.</li>';

  // weight
  $('wList').innerHTML = weights.map(w => li(w, `<b>${w.kg.toFixed(1)} kg</b>`)).join('');
  // walks
  const favs = list('route').sort((a, b) => a.name.localeCompare(b.name)), cur = $('favPick').value;
  $('favPick').innerHTML = '<option value="">No favourite: just time it</option>' +
    favs.map(r => `<option value="${esc(r.id)}">⭐ ${esc(r.name)}${r.km ? ` (${r.km.toFixed(1)} km)` : ''}</option>`).join('');
  if (cur && favs.some(r => r.id === cur)) $('favPick').value = cur;
  $('routeList').innerHTML = list('route').sort((a, b) => a.name.localeCompare(b.name)).map(r => {
    const s = routeStats(r);
    return `<li data-route="${esc(r.id)}" style="cursor:pointer"><span class="what">⭐ <b>${esc(r.name)}</b>
      <span class="who">${r.km ? r.km.toFixed(1) + ' km · ' : ''}usually ${s.usual} min · ${s.done.length ? `done ${s.done.length}× · last ${agoText(s.last.ts)}` : 'not done yet'}</span></span>
      <button class="btn sm" data-gor="${esc(r.id)}">⏱️ Go</button><button class="btn ghost sm" data-did="${esc(r.id)}">✓ Done</button></li>`;
  }).join('') || '<li class="hint">No named walks yet. Tap a walk below and choose ⭐ Name this walk.</li>';
  const phCount = {}; Object.values(photos).forEach(p => { if (p.walkId) phCount[p.walkId] = (phCount[p.walkId] || 0) + 1; });
  $('walkList').innerHTML = walks.map(w => li(w, walkText(w) + (phCount[w.id] ? `<span class="tag">📷 ${phCount[w.id]}</span>` : ''), '<span class="link">›</span>')
    .replace('<li>', `<li data-walk="${esc(w.id)}" style="cursor:pointer">`)).join('') || '<li>No walks yet.</li>';
  // food
  $('fGrams').textContent = target;
  $('fSplit').innerHTML = plan.p > 0
    ? `<span>🥣 <b>${Math.round(plan.dry)} g</b> kibble</span><span>+</span><span>🍖 <b>${Math.round(plan.topper)} g</b> topper</span>`
    : `<span>🥣 <b>${Math.round(plan.dry)} g</b> kibble</span>`;
  $('fMeals').innerHTML = Array.from({ length: Number(settings.meals) }, (_, i) =>
    `<div class="meal"><span>Meal ${i + 1}</span><b>${Math.round(plan.dryMeal)} g</b><span>kibble</span>${plan.p > 0 ? `<b>${Math.round(plan.topperMeal)} g</b><span>topper</span>` : ''}</div>`).join('');
  $('fCalc').innerHTML = (plan.useTarget
    ? `She weighs <b>${plan.now.toFixed(1)} kg</b>, above her <b>${plan.kg.toFixed(1)} kg</b> target, so she's fed for her target weight:<br>`
    : `How it's worked out, for Stella at <b>${plan.kg.toFixed(1)} kg</b> (latest weigh-in):<br>`) + `
    Resting energy = 70 × ${plan.kg.toFixed(1)}<sup>0.75</sup> = <b>${Math.round(plan.rer)} kcal</b><br>
    × ${settings.factor} lifestyle = <b>${Math.round(plan.mer)} kcal a day</b><br>
    ${plan.p > 0
      ? `Bowl mix: ${100 - Math.round(plan.p * 100)}% kibble (${settings.kcal} kcal/100 g) + ${Math.round(plan.p * 100)}% topper (${settings.topperKcal} kcal/100 g) = <b>${Math.round(plan.mixKcal)} kcal per 100 g</b><br>
         ${Math.round(plan.mer)} ÷ ${Math.round(plan.mixKcal)} × 100 = <b>${target} g a day</b> (${Math.round(plan.dry)} g kibble + ${Math.round(plan.topper)} g topper)<br>`
      : `÷ ${settings.kcal} kcal per 100 g = <b>${target} g a day</b><br>`}
    Treats count too: keep them under ~${Math.round(plan.mer * 0.1)} kcal a day (10%).`;
  $('fList').innerHTML = meals.filter(m => m.ts >= startOfDay()).map(m => li(m, `🥣 <b>${m.grams} g</b>`)).join('') || '<li>No meals logged today.</li>';

  try { renderDrill(); } catch (err) { console.error(err); }
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => delEntry(b.dataset.del));
  const active = document.querySelector('.tab.active').id;
  if (active === 'tab-weight') renderWeightChart();
  if (active === 'tab-walks') renderWalkChart();
}

// ---------- weight ----------
$('wDate').value = new Date().toISOString().slice(0, 10);
$('wAdd').onclick = () => {
  const kg = parseFloat($('wKg').value);
  if (!(kg > 1 && kg < 40)) return toast('Enter her weight in kg');
  const d = $('wDate').value ? new Date($('wDate').value + 'T12:00') : new Date();
  const ts = startOfDay(d) === startOfDay() ? Date.now() : d.getTime();
  addEntry({ type: 'weight', kg, ts }); $('wKg').value = ''; toast(pick(QUIPS.weight));
};
// Calendar file (.ics): works with Google Calendar and Apple Calendar, and gives real phone notifications.
function downloadIcs(filename, events) {
  const two = n => String(n).padStart(2, '0');
  const local = d => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const clean = s => s.replace(/([,;\\])/g, '\\$1');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stella app//EN'];
  events.forEach((e, i) => lines.push('BEGIN:VEVENT', `UID:stella-${Date.now()}-${i}@stella`, `DTSTAMP:${stamp}`,
    `DTSTART:${local(e.start)}`, 'DURATION:PT10M', ...(e.rrule ? [`RRULE:${e.rrule}`] : []),
    `SUMMARY:${clean(e.summary)}`, `DESCRIPTION:${clean(e.desc)}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${clean(e.summary)}`, 'END:VALARM', 'END:VEVENT'));
  lines.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  a.download = filename; a.click();
  toast('Open the file to add it to your calendar');
}
$('wIcs').onclick = () => {
  const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); d.setHours(9, 0, 0, 0);
  downloadIcs('weigh-in-parade.ics', [{ start: d, rrule: 'FREQ=WEEKLY;BYDAY=SU', summary: '⚖️ Weigh-in parade: Stella',
    desc: 'Report to the scales, recruit. Log it in the Stella app.' }]);
};
$('wNotif').onclick = async () => {
  if (!('Notification' in window)) return toast('Install the app to the home screen first');
  const p = await Notification.requestPermission();
  toast(p === 'granted' ? "You'll get a nudge when she's due" : 'Notifications not allowed');
  maybeNotify();
};
async function notify(title, body, tag) {
  const reg = await navigator.serviceWorker?.getRegistration();
  const opts = { body, icon: 'icon-192.png', tag };
  reg ? reg.showNotification(title, opts) : new Notification(title, opts);
}
async function maybeNotify() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  // Weekly stink report: one notification each time the stink level goes up.
  const s = stinkInfo();
  if (s) {
    const seen = load('stella.stinkSeen', {});
    if (seen.bath !== s.bath.id || s.lvl > seen.lvl) {
      save('stella.stinkSeen', { bath: s.bath.id, lvl: s.lvl });
      if (s.lvl > 0) notify(`🪰 Stink report: ${s.name}`, s.quip, 'stink');
    }
  }
  const lastW = list('weight')[0];
  if (lastW && Date.now() - lastW.ts <= 7 * DAY) return;
  if (load('stella.notified', 0) > Date.now() - DAY) return;
  save('stella.notified', Date.now());
  notify('⚖️ Weigh-in parade!', "It's been a week. Recruit to the scales!", 'weigh');
}

// ---------- bath time & stink-o-meter ----------
const STINK = [
  { name: 'Minty fresh', color: '#4f7d1f', flies: 0, quip: 'Smells like shampoo and victory. Cleared for sofa deployment and maximum cuddles.' },
  { name: 'Eau de dog', color: '#8a8a12', flies: 1, quip: 'A faint whiff detected downwind. Still rated cuddle-safe. One fly is investigating.' },
  { name: 'Field funk', color: '#b97c0c', flies: 3, quip: 'The flies have started enlisting. Sofa privileges under review.' },
  { name: 'Tactical stench', color: '#d9550f', flies: 6, quip: 'The flies have formed a squadron. Gas masks advised for close-range cuddles.' },
  { name: '☣️ Biohazard', color: '#a3260c', flies: 10, quip: 'BATH DAY. The neighbours have filed complaints. Deploy Operation Suds immediately.' },
  { name: '💀 Code brown', color: '#6b1606', flies: 15, quip: 'Bath overdue! The flies have unionised and are demanding dental. Evacuate the sofa.' },
];
function stinkInfo() {
  const bath = list('bath')[0]; if (!bath) return null;
  const days = Math.max(0, Math.round((startOfDay() - startOfDay(bath.ts)) / DAY));
  const lvl = days >= 35 ? 5 : Math.min(4, Math.floor(days / 7));
  return Object.assign({ bath, days, lvl, pct: Math.min(100, days / 28 * 100) }, STINK[lvl]);
}
function flyHtml(n, cls = 'fly') {
  // Positions and timings are fixed per fly so they don't jump around on every render.
  return Array.from({ length: n }, (_, i) => {
    const x = (i * 37 + 11) % 88 + 3, y = (i * 53 + 7) % 70 + 5, d = 2.2 + (i * 0.7) % 2.5, delay = -(i * 0.45);
    return `<span class="${cls}" style="left:${x}%;top:${y}%;--d:${d}s;--delay:${delay}s">${cls === 'fly' ? '' : '〰️'}</span>`;
  }).join('');
}
function renderStink() {
  const s = stinkInfo();
  if (!s) {
    $('stinkName').textContent = 'UNKNOWN'; $('stinkName').style.color = ''; $('stinkDays').textContent = 'No baths logged yet.';
    $('stinkQuip').textContent = 'Log her next bath to arm the Stink-o-Meter.'; $('stinkFill').style.width = '100%';
    $('stinkFlies').innerHTML = $('avatarFlies').innerHTML = ''; $('stinkFlies').dataset.n = $('avatarFlies').dataset.l = ''; return;
  }
  $('stinkName').textContent = s.name.toUpperCase(); $('stinkName').style.color = s.color;
  const due = s.bath.ts + 28 * DAY, left = Math.round((startOfDay(due) - startOfDay()) / DAY);
  $('stinkDays').textContent = `Day ${s.days} since last bath · ` + (left > 0 ? `next bath due ${fmtDate(due)} (${left} days)` : left === 0 ? 'bath due TODAY' : `bath overdue by ${-left} day${left === -1 ? '' : 's'}`);
  $('stinkQuip').textContent = s.quip;
  $('stinkFill').style.width = (100 - s.pct) + '%';
  if ($('stinkFlies').dataset.n !== String(s.flies)) { $('stinkFlies').innerHTML = flyHtml(s.flies); $('stinkFlies').dataset.n = s.flies; }
  if ($('avatarFlies').dataset.l !== String(s.lvl)) {
    $('avatarFlies').innerHTML = flyHtml(Math.max(0, s.lvl - 1)) + (s.lvl >= 2 ? flyHtml(Math.min(3, s.lvl - 1), 'whiff') : '');
    $('avatarFlies').dataset.l = s.lvl;
  }
}
$('bathBtn').onclick = () => {
  if (!confirm('Confirm: Stella has been bathed today? 🛁')) return;
  addEntry({ type: 'bath', ts: Date.now() }); toast(pick(QUIPS.bath));
};
$('stinkIcs').onclick = () => {
  const s = stinkInfo(); if (!s) return toast('Log a bath first');
  downloadIcs('stink-reports.ics', [1, 2, 3, 4].map(w => {
    const d = new Date(s.bath.ts + w * 7 * DAY); d.setHours(18, 0, 0, 0);
    return { start: d, summary: `🪰 Stink report: ${STINK[w].name} (week ${w})`, desc: STINK[w].quip };
  }));
};
function openBathLog() {
  const baths = list('bath');
  openModal(`<h2>🧾 Bath log</h2>
    <ul class="list">${baths.map(b => li(b, `🛁 <b>${new Date(b.ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</b>`)).join('') || '<li>No baths logged.</li>'}</ul>
    <label>Bathed on a different day? <input id="bathDate" type="date"></label>
    <button class="btn" id="bathPast">Log that bath</button>`);
  $('modalBody').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { delEntry(b.dataset.del); openBathLog(); });
  $('bathPast').onclick = () => {
    const v = $('bathDate').value; if (!v) return toast('Pick the date first');
    addEntry({ type: 'bath', ts: new Date(v + 'T18:00').getTime() }); toast(pick(QUIPS.bath)); openBathLog();
  };
}
$('bathHist').onclick = openBathLog;

// ---------- chonk alerts ----------
function chonkInfo() {
  const ws = list('weight'); if (!ws.length) return null;
  const latest = ws[0], target = parseFloat(settings.target);
  const ref = ws.find(w => latest.ts - w.ts >= 3 * DAY && latest.ts - w.ts <= 35 * DAY);
  const gain = ref ? latest.kg - ref.kg : 0, days = ref ? Math.round((latest.ts - ref.ts) / DAY) : 0;
  if (ref && gain >= 0.8) return { lvl: 3, title: '🚨 CHONK ALERT: DEFCON 1',
    text: `Recruit has gained <b>${gain.toFixed(1)} kg in ${days} days</b>. Either the scales have defected to the enemy, or someone is running a black-market biscuit operation. Rations are now under military supervision.`,
    serious: 'Real talk: re-weigh her in a few days. If the gain is real, give the vet a ring.' };
  if (ref && gain >= 0.4) return { lvl: 2, title: '⚠️ CHONK WATCH',
    text: `Up <b>${gain.toFixed(1)} kg in ${days} days</b>. Suspected treat smuggling. Interrogations begin at dawn. Extra patrols ordered.`,
    serious: 'Check the rations and keep treats small.' };
  if (target > 0 && latest.kg > target * 1.05) return { lvl: 1, title: '🍩 OVER REGULATION WEIGHT',
    text: `<b>${(latest.kg - target).toFixed(1)} kg</b> over her ${target} kg target. The uniform is getting snug. Rations are set for her target weight.`, serious: '' };
  if (ref && gain <= -0.5 && days <= 14) return { lvl: 1, title: '📉 RAPID WEIGHT LOSS',
    text: `Down <b>${(-gain).toFixed(1)} kg in ${days} days</b>.`, serious: "Not a joke: make sure she's eating her rations, and call the vet if it keeps dropping." };
  return null;
}
function renderChonk() {
  const c = chonkInfo(), html = c ? `<h3>${c.title}</h3><p>${c.text}</p>${c.serious ? `<p class="serious">${c.serious}</p>` : ''}` : '';
  ['chonkBanner', 'chonkWeight'].forEach(id => {
    const el = $(id); if (!el) return;
    el.className = c ? 'chonk lvl' + c.lvl : 'chonk hidden'; el.innerHTML = html;
  });
}

// ---------- walks / GPS ----------
let map, line, dot, watchId, timer, wakeLock;
let walk = load('stella.walk', null);  // in-progress walk survives a reload

function initMap() {
  if (map || typeof L === 'undefined') { map && map.invalidateSize(); return; }
  map = L.map('map', { zoomControl: false }).setView([51.5, -0.12], 15);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  line = L.polyline([], { color: '#4b5320', weight: 5 }).addTo(map);
  dot = L.circleMarker([0, 0], { radius: 8, color: '#fff', fillColor: '#4b5320', fillOpacity: 1, weight: 3 });
  setTimeout(() => map.invalidateSize(), 300);
  if (walk) { line.setLatLngs(walk.pts); if (walk.pts.length) map.setView(walk.pts[walk.pts.length - 1], 16); drawGuide(); }
  else navigator.geolocation?.getCurrentPosition(p => map.setView([p.coords.latitude, p.coords.longitude], 16), () => {}, { timeout: 8000 });
}
function haversine([a1, o1], [a2, o2]) {
  const R = 6371, r = Math.PI / 180, dA = (a2 - a1) * r, dO = (o2 - o1) * r;
  const h = Math.sin(dA / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(dO / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function elapsedText(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = n => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${two(m)}:${two(s % 60)}`;
}
function tick() {
  if (!walk) return;
  $('liveTime').textContent = elapsedText(Date.now() - walk.start);
  $('liveKm').textContent = (walk.km || 0).toFixed(2);
  const r = walk.routeId && entries[walk.routeId];
  $('walkBanner').innerHTML = `⏱️ Patrol under way${r ? `: ${esc(r.name)}` : ''} · <b>${Math.floor((Date.now() - walk.start) / 60000)} min</b> <button>End patrol</button>`;
}
function onPos(p) {
  if (!walk || p.coords.accuracy > 40) return;   // ignore poor GPS fixes
  const pt = [+p.coords.latitude.toFixed(5), +p.coords.longitude.toFixed(5)];
  const last = walk.pts[walk.pts.length - 1];
  walk.here = pt;
  if (last) { const d = haversine(last, pt); if (d < 0.005) return; walk.km += d; }
  walk.pts.push(pt); save('stella.walk', walk);
  if (map) { line.setLatLngs(walk.pts); dot.setLatLng(pt).addTo(map); map.panTo(pt); }
  tick();
}
function startTimer() { clearInterval(timer); timer = setInterval(tick, 1000); tick(); }
async function startTracking() {
  startTimer();
  if (!navigator.geolocation) return toast('GPS not available on this device');
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(onPos, err => toast('GPS: ' + err.message), { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
}
// Show either the "start a patrol" choices or the live patrol panel.
function showPatrol() {
  const live = !!walk, gps = live && walk.mode !== 'timer';
  $('patrolIdle').classList.toggle('hidden', live); $('patrolLive').classList.toggle('hidden', !live);
  $('walkBanner').classList.toggle('hidden', !live);
  $('patrolTitle').textContent = !live ? 'Start a patrol' : gps ? '📡 Patrol under way (GPS)' : '⏱️ Patrol under way';
  if (!live) return;
  const r = walk.routeId && entries[walk.routeId];
  $('patrolWhat').innerHTML = (r ? `⭐ <b>${esc(r.name)}</b>${r.km ? ` · ${r.km.toFixed(1)} km` : ''}` : gps ? '📡 <b>New route</b>' : '⏱️ <b>Timing a patrol</b>') +
    ` · started ${fmtTime(walk.start)}` + (gps ? '' : '<br><small>Timer keeps going if you close the app. Tap End patrol when you get home.</small>');
  $('map').classList.toggle('hidden', !gps); $('liveKmBox').classList.toggle('hidden', !gps);
  if (gps) setTimeout(() => { initMap(); map && map.invalidateSize(); drawGuide(); }, 100);
  tick();
}
$('walkPhotoIn').onchange = async ev => {
  const files = [...ev.target.files]; ev.target.value = '';
  if (!walk || !files.length) return;
  const here = walk.here || walk.pts[walk.pts.length - 1];
  const added = await addPhotos(files, here ? { walkId: walk.id, lat: here[0], lng: here[1] } : { walkId: walk.id });
  if (map && here && added[0] && typeof L !== 'undefined') L.marker(here, { icon: photoPin(added[0]) }).addTo(map);
};
let guide = null;   // dotted line showing a named walk's route while you walk it
function drawGuide() {
  if (guide) { guide.remove(); guide = null; }
  const r = walk && walk.routeId && entries[walk.routeId];
  if (!map || !r || !r.route || r.route.length < 2) return;
  guide = L.polyline(r.route, { color: '#e8641b', weight: 4, dashArray: '6 8', opacity: .9 }).addTo(map);
  if (!walk.pts.length) map.fitBounds(guide.getBounds(), { padding: [20, 20] });
}
function beginWalk(routeId, mode = 'gps') {
  if (walk) { showTab('walks'); return toast('A patrol is already under way. End it first'); }
  walk = { id: uid(), start: Date.now(), pts: [], km: 0, mode };
  if (routeId) walk.routeId = routeId;
  save('stella.walk', walk);
  closeModal(); showTab('walks');
  if (line) line.setLatLngs([]);
  showPatrol();
  if (mode === 'gps') startTracking(); else startTimer();
  const r = routeId && entries[routeId];
  toast(mode === 'timer' ? `⏱️ Timer started${r ? `: ${r.name}` : ''}. Move out!` : r ? `Patrolling ${r.name}. Follow the dotted line` : '📡 GPS patrol started. Move out!');
}
function compactRoute(pts) {
  if (!pts || pts.length <= 300) return pts || [];
  const step = pts.length / 300;
  return Array.from({ length: 300 }, (_, i) => pts[Math.floor(i * step)]).concat([pts[pts.length - 1]]);
}
// Stop everything and go back to the "start a patrol" panel.
function clearWalk() {
  if (watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
  watchId = null; clearInterval(timer); wakeLock?.release?.(); wakeLock = null;
  walk = null; save('stella.walk', null);
  if (guide) { guide.remove(); guide = null; }
  if (map) { line.setLatLngs([]); dot.remove(); map.eachLayer(l => { if (l instanceof L.Marker) map.removeLayer(l); }); }
  $('liveTime').textContent = '00:00'; $('liveKm').textContent = '0.00';
  showPatrol(); render();
}
// "Patrol complete" sheet: check the details, optionally save as a favourite, then save or discard.
function openFinish() {
  const w = walk; if (!w) return;
  const mins = Math.max(1, Math.round(((w.endAt || Date.now()) - w.start) / 60000));
  const route = compactRoute(w.pts), hasRoute = route.length > 1;
  const r = w.routeId && entries[w.routeId];
  const guess = !r && hasRoute ? matchRoute({ route, km: w.km }) : null;
  const km = w.mode === 'timer' ? (r && r.km) || 0 : +(w.km || 0).toFixed(2);
  openModal(`<h2>🎖️ Patrol complete</h2>
    <p class="hint">${r ? `⭐ <b>${esc(r.name)}</b> · ` : guess ? `Looks like ⭐ <b>${esc(guess.name)}</b> · ` : ''}started ${fmtTime(w.start)}, ${agoText(w.start)}</p>
    ${hasRoute ? '<div id="fnMap" class="map"></div>' : ''}
    <div class="form-grid">
      <label>Minutes <input id="fnMin" type="number" min="1" inputmode="numeric" value="${mins}"></label>
      <label>km <input id="fnKm" type="number" step="0.01" min="0" inputmode="decimal" value="${km || ''}" placeholder="optional"></label>
    </div>
    <p class="hint">Forgot to stop the timer? Just fix the minutes before saving.</p>
    ${r || guess ? '' : `<label class="check"><input type="checkbox" id="fnFav"> ⭐ Save as a favourite route</label>
      <input id="fnName" class="hidden" placeholder="Route name, e.g. Park loop" maxlength="40">`}
    <button class="btn big" id="fnSave">💾 Save patrol</button>
    <div class="row"><button class="btn ghost" id="fnKeep">↩ Keep walking</button><button class="btn ghost danger" id="fnDiscard">🗑 Discard</button></div>`);
  if ($('fnFav')) $('fnFav').onchange = () => { $('fnName').classList.toggle('hidden', !$('fnFav').checked); if ($('fnFav').checked) $('fnName').focus(); };
  $('fnKeep').onclick = () => { delete walk.endAt; save('stella.walk', walk); closeModal(); };
  $('fnDiscard').onclick = () => { if (confirm("Discard this patrol? It won't be saved.")) { closeModal(); clearWalk(); toast('Patrol discarded. As you were.'); } };
  $('fnSave').onclick = () => {
    const minutes = parseInt($('fnMin').value, 10), kmVal = parseFloat($('fnKm').value) || 0;
    if (!(minutes > 0)) return toast('Check the minutes');
    let routeId = (r && r.id) || (guess && guess.id) || null;
    if ($('fnFav') && $('fnFav').checked) {
      const name = $('fnName').value.trim(); if (!name) return toast('Give the route a name');
      const fav = { id: uid(), type: 'route', name, ts: Date.now(), route, km: kmVal, minutes };
      addEntry(fav); routeId = fav.id;
    }
    const done = { id: w.id || uid(), type: 'walk', ts: w.start, minutes, km: kmVal, route: hasRoute ? route : ((r && r.route) || []) };
    if (routeId) done.routeId = routeId;
    addEntry(done);
    closeModal(); clearWalk();
    toast(`Patrol saved: ${minutes} min. ${pick(QUIPS.walk)}`);
  };
  if (hasRoute && typeof L !== 'undefined') {
    modalMap = L.map('fnMap', { zoomControl: false, attributionControl: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(modalMap);
    const ln = L.polyline(route, { color: '#e8641b', weight: 5 }).addTo(modalMap);
    modalMap.fitBounds(ln.getBounds(), { padding: [24, 24] });
    setTimeout(() => modalMap && modalMap.invalidateSize(), 200);
  }
}
$('walkBtn').onclick = () => beginWalk(null, 'gps');
$('timerBtn').onclick = () => beginWalk($('favPick').value || null, 'timer');
$('endBtn').onclick = () => { if (!walk) return; walk.endAt = Date.now(); save('stella.walk', walk); openFinish(); };
$('walkBanner').onclick = ev => { if (ev.target.tagName === 'BUTTON' && walk) { showTab('walks'); $('endBtn').click(); } };
document.addEventListener('visibilitychange', async () => {
  if (walk && document.visibilityState === 'visible' && !wakeLock) { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
});
$('mAdd').onclick = () => {
  const minutes = parseInt($('mMin').value, 10);
  if (!(minutes > 0)) return toast('Enter the minutes walked');
  addEntry({ type: 'walk', ts: Date.now(), minutes, km: parseFloat($('mKm').value) || 0 });
  $('mMin').value = $('mKm').value = ''; toast('Patrol logged. ' + pick(QUIPS.walk));
};

// ---------- Google Maps Timeline import ----------
// Handles the three export formats Google has used:
//  A) Android on-device export: { semanticSegments: [{ startTime, endTime, activity: { topCandidate: { type: 'WALKING' }, distanceMeters, start: { latLng: '51.5°, -0.1°' } } }, { timelinePath: [{ point, time }] }] }
//  B) iPhone export: [ { startTime, endTime, activity: { topCandidate: { type: 'walking' }, distanceMeters: '1234', start: 'geo:51.5,-0.1' } }, { timelinePath: [{ point: 'geo:..', durationMinutesOffsetFromStartTime: '5' }] } ]
//  C) Older Google Takeout: { timelineObjects: [{ activitySegment: { activityType: 'WALKING', duration: { startTimestamp, endTimestamp }, distance, waypointPath, simplifiedRawPath } }] }
const WALK_TYPES = /WALK|ON_FOOT|HIKING|RUNNING/i;
function gmPoint(v) {
  if (!v) return null;
  if (typeof v === 'object') {
    if (v.latLng) return gmPoint(v.latLng);
    const la = v.latitudeE7 ?? v.latE7, lo = v.longitudeE7 ?? v.lngE7;
    return la != null && lo != null ? [+(la / 1e7).toFixed(5), +(lo / 1e7).toFixed(5)] : null;
  }
  const m = String(v).match(/(-?\d+(?:\.\d+)?)[°\s]*,\s*(-?\d+(?:\.\d+)?)/);
  return m ? [+(+m[1]).toFixed(5), +(+m[2]).toFixed(5)] : null;
}
function parseTimeline(data) {
  const walks = [];
  const add = (start, end, km, route, kind) => {
    const s = Date.parse(start), e = Date.parse(end);
    if (!s || !e || !WALK_TYPES.test(kind || '')) return;
    const minutes = Math.round((e - s) / 60000);
    if (minutes < 3) return;
    walks.push({ start: s, end: e, minutes, km: +(km || 0).toFixed(2), route: (route || []).filter(Boolean) });
  };
  // Formats A and B share "segments" with activity / timelinePath.
  const segs = Array.isArray(data) ? data : data.semanticSegments;
  if (Array.isArray(segs)) {
    const paths = [];   // [time, point]
    segs.forEach(sg => {
      if (!Array.isArray(sg.timelinePath)) return;
      const base = Date.parse(sg.startTime);
      sg.timelinePath.forEach(p => {
        const t = p.time ? Date.parse(p.time) : base + (+p.durationMinutesOffsetFromStartTime || 0) * 60000;
        const pt = gmPoint(p.point); if (pt && t) paths.push([t, pt]);
      });
    });
    paths.sort((a, b) => a[0] - b[0]);
    segs.forEach(sg => {
      const a = sg.activity; if (!a) return;
      const kind = a.topCandidate?.type || '';
      const s = Date.parse(sg.startTime), e = Date.parse(sg.endTime);
      let route = paths.filter(([t]) => t >= s && t <= e).map(p => p[1]);
      if (route.length < 2) route = [gmPoint(a.start), gmPoint(a.end)];
      let km = (+a.distanceMeters || 0) / 1000;
      if (!km && route.length > 1) km = route.slice(1).reduce((d, p, i) => d + haversine(route[i], p), 0);
      add(sg.startTime, sg.endTime, km, route, kind);
    });
  }
  // Format C.
  if (Array.isArray(data.timelineObjects)) {
    data.timelineObjects.forEach(o => {
      const a = o.activitySegment; if (!a) return;
      const pts = (a.simplifiedRawPath?.points || a.waypointPath?.waypoints || []).map(gmPoint);
      const route = [gmPoint(a.startLocation), ...pts, gmPoint(a.endLocation)];
      add(a.duration?.startTimestamp, a.duration?.endTimestamp, (a.distance || a.waypointPath?.distanceMeters || 0) / 1000, route, a.activityType);
    });
  }
  return walks.sort((x, y) => y.start - x.start);
}

let gmWalks = [];
const gmId = w => 'gm-' + w.start;
function gmIsDupe(w) {
  if (entries[gmId(w)]) return 'already imported';
  const clash = list('walk').find(x => x.ts < w.end && x.ts + x.minutes * 60000 > w.start);
  return clash ? 'already tracked' : '';
}
function gmRender() {
  const days = +$('gmRange').value;
  const shown = gmWalks.filter(w => !days || w.start >= startOfDay() - (days - 1) * DAY);
  $('gmList').innerHTML = shown.map(w => {
    const i = gmWalks.indexOf(w), dupe = gmIsDupe(w), named = matchRoute(w);
    return `<li class="${dupe ? 'dupe' : ''}" data-gm="${i}"><input type="checkbox" ${w.pick && !dupe ? 'checked' : ''} ${dupe ? 'disabled' : ''}>
      <span class="what">🦮 ${named ? `<span class="tag star">⭐ ${esc(named.name)}</span> ` : ''}<b>${w.minutes} min</b>${w.km ? ` · ${w.km.toFixed(2)} km` : ''}${dupe ? `<span class="tag">${dupe}</span>` : ''}
      <span class="who">${new Date(w.start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmtTime(w.start)}–${fmtTime(w.end)}</span></span>${mapsLink(w.route)}</li>`;
  }).join('') || '<li>No walks in this period.</li>';
  $('gmList').querySelectorAll('li[data-gm]').forEach(el => {
    const w = gmWalks[+el.dataset.gm], cb = el.querySelector('input');
    el.onclick = ev => { if (ev.target.tagName === 'A' || cb.disabled) return; if (ev.target !== cb) cb.checked = !cb.checked; w.pick = cb.checked; gmCount(); };
  });
  gmCount();
}
function gmCount() {
  const n = gmWalks.filter(w => w.pick && !gmIsDupe(w) && (!+$('gmRange').value || w.start >= startOfDay() - (+$('gmRange').value - 1) * DAY)).length;
  $('gmSave').textContent = n ? `Save ${n} walk${n === 1 ? '' : 's'}` : 'Tick the walks to save';
  $('gmSave').disabled = !n;
}
$('gmFile').onchange = async ev => {
  const file = ev.target.files[0]; ev.target.value = '';
  if (!file) return;
  toast('Reading Timeline…');
  try {
    gmWalks = parseTimeline(JSON.parse(await file.text()));
  } catch { return toast("That doesn't look like a Google Timeline file"); }
  if (!gmWalks.length) return toast('No walks found in that file');
  gmWalks.forEach(w => { w.pick = true; });
  $('gmResults').classList.remove('hidden');
  gmRender();
  toast(`Found ${gmWalks.length} walks`);
};
$('gmRange').onchange = gmRender;
$('gmAll').onclick = () => { gmWalks.forEach(w => { w.pick = true; }); gmRender(); };
$('gmNone').onclick = () => { gmWalks.forEach(w => { w.pick = false; }); gmRender(); };
$('gmSave').onclick = () => {
  const days = +$('gmRange').value;
  const pick = gmWalks.filter(w => w.pick && !gmIsDupe(w) && (!days || w.start >= startOfDay() - (days - 1) * DAY));
  pick.forEach(w => {
    let route = w.route;
    if (route.length > 300) { const step = route.length / 300; route = Array.from({ length: 300 }, (_, i) => w.route[Math.floor(i * step)]); }
    const e = { id: gmId(w), type: 'walk', ts: w.start, minutes: w.minutes, km: w.km, route, source: 'google' };
    const named = matchRoute(w); if (named) e.routeId = named.id;
    addEntry(e);
  });
  toast(`Saved ${pick.length} walk${pick.length === 1 ? '' : 's'} from Google Maps`);
  gmWalks = []; $('gmResults').classList.add('hidden');
};

// ---------- photos ----------
// Photos live in IndexedDB on the phone (localStorage is too small) and, with sharing on,
// in Firestore: a small thumbnail per photo in "photos", the full image in "photoFull" (loaded when opened).
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('stella', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('photos'); r.result.createObjectStore('full'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => { const t = db.transaction(store, mode); const req = fn(t.objectStore(store)); t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); });
  };
  return { get: (s, k) => run(s, 'readonly', o => o.get(k)), put: (s, k, v) => run(s, 'readwrite', o => o.put(v, k)),
    del: (s, k) => run(s, 'readwrite', o => o.delete(k)), all: s => run(s, 'readonly', o => o.getAll()) };
})();

function readImage(file) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error('Not an image')); img.src = URL.createObjectURL(file); });
}
function shrink(img, max, q) {
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}
async function addPhotos(files, extra = {}) {
  const added = [];
  if (files.length > 1) toast(`Adding ${files.length} photos…`);
  for (const file of files) {
    try {
      const img = await readImage(file);
      let full = shrink(img, 1600, 0.8);
      if (full.length > 900000) full = shrink(img, 1200, 0.7);   // stay well under Firestore's 1 MB per item
      const fresh = Math.abs(Date.now() - file.lastModified) < 5 * 60000;
      const meta = Object.assign({ id: uid(), ts: !extra.walkId && file.lastModified && !fresh ? file.lastModified : Date.now(),
        by: me || 'Someone', byId: meId, caption: '', thumb: shrink(img, 360, 0.72) }, extra);
      URL.revokeObjectURL(img.src);
      photos[meta.id] = meta;
      await idb.put('photos', meta.id, meta); await idb.put('full', meta.id, full);
      if (fb) { fb.famRef.collection('photos').doc(meta.id).set(meta); fb.famRef.collection('photoFull').doc(meta.id).set({ data: full }); }
      added.push(meta);
    } catch (e) { toast("Couldn't add one photo"); }
  }
  if (added.length) { toast(added.length === 1 ? pick(QUIPS.photo) : `${added.length} recon photos filed 📷`); renderPhotos(); render(); }
  return added;
}
function updatePhoto(id, patch) {
  const p = photos[id]; if (!p) return;
  Object.assign(p, patch); idb.put('photos', id, p); renderPhotos();
  if (fb) fb.famRef.collection('photos').doc(id).set(patch, { merge: true });
}
function deletePhoto(id) {
  delete photos[id]; idb.del('photos', id); idb.del('full', id); renderPhotos(); render();
  if (fb) { fb.famRef.collection('photos').doc(id).delete(); fb.famRef.collection('photoFull').doc(id).delete(); }
}
async function getFull(id) {
  let data = await idb.get('full', id).catch(() => null);
  if (!data && fb) {
    try { data = (await fb.famRef.collection('photoFull').doc(id).get()).data()?.data; if (data) idb.put('full', id, data); } catch {}
  }
  return data;
}
const thumbBtn = p => `<button class="ph" data-photo="${esc(p.id)}"><img src="${esc(p.thumb)}" alt="" loading="lazy">${p.walkId ? '<span class="ph-tag">🦮</span>' : ''}</button>`;
const photoPin = p => L.divIcon({ className: 'ph-pin', html: `<img src="${esc(p.thumb)}" alt="">`, iconSize: [44, 44], iconAnchor: [22, 22] });

function renderPhotos() {
  const all = Object.values(photos).sort((a, b) => b.ts - a.ts);
  const shown = photoFilter === 'walks' ? all.filter(p => p.walkId) : all;
  let html = '', month = '';
  shown.forEach(p => {
    const m = new Date(p.ts).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (m !== month) { html += (month ? '</div>' : '') + `<h3 class="month">${m}</h3><div class="grid">`; month = m; }
    html += thumbBtn(p);
  });
  if (month) html += '</div>';
  $('phGrid').innerHTML = html || `<div class="card"><p class="hint">${photoFilter === 'walks' ? 'No walk photos yet. Tap 📷 while tracking a walk.' : 'No photos yet. Add the first one above!'}</p></div>`;
  $('phCount').textContent = all.length ? `${all.length} photo${all.length === 1 ? '' : 's'}` : '';
  $('hPhotos').innerHTML = all.slice(0, 10).map(thumbBtn).join('') ||
    '<p class="hint">No photos yet. Add some in the <b>📷 Recon</b> tab or while on a walk.</p>';
}
$('phCam').onchange = $('phPick').onchange = async ev => { const f = [...ev.target.files]; ev.target.value = ''; if (f.length) await addPhotos(f); };

// ---------- pop-up sheet (photo viewer, walk details) ----------
function openModal(html) {
  if (modalMap) { modalMap.remove(); modalMap = null; }
  $('modalBody').innerHTML = html; $('modal').classList.remove('hidden'); $('modal').querySelector('.modal-box').scrollTop = 0;
  document.body.style.overflow = 'hidden';
}
function closeModal() {
  if (modalMap) { modalMap.remove(); modalMap = null; }
  $('modal').classList.add('hidden'); document.body.style.overflow = '';
}
$('modalX').onclick = closeModal;
$('modal').onclick = ev => { if (ev.target === $('modal')) closeModal(); };

async function openPhoto(id) {
  const p = photos[id]; if (!p) return;
  const w = p.walkId && entries[p.walkId];
  openModal(`<img id="pvImg" class="pv-img" src="${esc(p.thumb)}" alt="Photo of Stella">
    <input id="pvCap" class="pv-cap" placeholder="Add a caption…" value="${esc(p.caption)}">
    <p class="hint">${new Date(p.ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })} · ${fmtTime(p.ts)} · added by ${avatarHtml(p, 'av sm')} ${esc(p.by)}</p>
    ${w ? `<button class="btn ghost" data-walk="${esc(w.id)}">🦮 See this walk (${fmtDate(w.ts)}, ${w.minutes} min)</button>` : ''}
    <div class="row"><button class="btn" id="pvShare">⬇ Save / share</button><button class="btn ghost danger" id="pvDel">Delete</button></div>`);
  $('pvCap').onchange = () => { updatePhoto(id, { caption: $('pvCap').value.trim() }); toast('Caption saved'); };
  $('pvDel').onclick = () => { if (confirm('Delete this photo for everyone?')) { deletePhoto(id); closeModal(); toast('Photo deleted'); } };
  const full = await getFull(id);
  if (full && $('pvImg') && photos[id] === p) $('pvImg').src = full;
  $('pvShare').onclick = async () => {
    const blob = await (await fetch(full || p.thumb)).blob();
    const file = new File([blob], `stella-${new Date(p.ts).toISOString().slice(0, 10)}.jpg`, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Stella', text: p.caption || '' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  };
}

function openWalk(id) {
  const w = entries[id]; if (!w) return;
  const ph = Object.values(photos).filter(p => p.walkId === id).sort((a, b) => a.ts - b.ts);
  const hasRoute = w.route && w.route.length > 1;
  const r = routeOf(w);
  openModal(`<h2>🦮 ${new Date(w.ts).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    <p class="hint">${fmtTime(w.ts)} · <b>${w.minutes} min</b>${w.km ? ` · <b>${w.km.toFixed(2)} km</b>` : ''} · ${esc(w.by)}${w.source === 'google' ? ' · from Google Maps' : ''}</p>
    ${r ? `<button class="btn ghost" data-route="${esc(r.id)}">⭐ ${esc(r.name)} ›</button>`
        : `<button class="btn" id="wkName">⭐ Name this walk</button>
           ${list('route').length ? `<select id="wkPick"><option value="">…or it was one of our walks:</option>${list('route').map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>` : ''}`}
    ${hasRoute ? '<div id="wkMap" class="map"></div>' : '<p class="hint">No route map for this walk (it was added by hand).</p>'}
    <h2>Photos from this walk</h2>
    <div class="strip">${ph.map(thumbBtn).join('') || '<p class="hint">None yet.</p>'}</div>
    <div class="row" style="margin-top:8px"><label class="btn">📷 Add photos<input id="wkAdd" type="file" accept="image/*" multiple hidden></label>${hasRoute ? mapsLink(w.route) : ''}</div>`);
  $('wkAdd').onchange = async ev => { const f = [...ev.target.files]; ev.target.value = ''; if (f.length) { await addPhotos(f, { walkId: id }); openWalk(id); } };
  if ($('wkName')) $('wkName').onclick = () => {
    const name = (prompt('Name this walk (e.g. "Park loop")') || '').trim();
    if (!name) return;
    const route = { id: uid(), type: 'route', name, ts: Date.now(), route: w.route || [], km: w.km || 0, minutes: w.minutes };
    addEntry(route); addEntry(Object.assign({}, w, { routeId: route.id }));
    toast(`⭐ Saved "${name}" to Our walks`); openWalk(id);
  };
  if ($('wkPick')) $('wkPick').onchange = () => {
    const rid = $('wkPick').value; if (!rid) return;
    addEntry(Object.assign({}, w, { routeId: rid })); toast('Labelled'); openWalk(id);
  };
  if (hasRoute && typeof L !== 'undefined') {
    modalMap = L.map('wkMap', { zoomControl: false, attributionControl: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(modalMap);
    const ln = L.polyline(w.route, { color: '#4b5320', weight: 5 }).addTo(modalMap);
    L.circleMarker(w.route[0], { radius: 6, color: '#fff', fillColor: '#4b5320', fillOpacity: 1, weight: 2 }).addTo(modalMap);
    modalMap.fitBounds(ln.getBounds(), { padding: [24, 24] });
    ph.filter(p => p.lat != null).forEach(p => L.marker([p.lat, p.lng], { icon: photoPin(p) }).addTo(modalMap).on('click', () => openPhoto(p.id)));
    setTimeout(() => modalMap && modalMap.invalidateSize(), 200);
  }
}

// ---------- named walks ----------
function openRoute(id) {
  const r = entries[id]; if (!r) return;
  const s = routeStats(r), hasRoute = r.route && r.route.length > 1;
  const pics = Object.values(photos).filter(p => s.done.some(w => w.id === p.walkId)).sort((a, b) => b.ts - a.ts);
  openModal(`<input id="rtName" class="name-in" value="${esc(r.name)}" aria-label="Walk name">
    <p class="hint">${r.km ? `<b>${r.km.toFixed(2)} km</b> · ` : ''}usually <b>${s.usual} min</b> · ${s.done.length ? `done <b>${s.done.length}×</b>, last ${agoText(s.last.ts)}` : 'not done yet'}</p>
    ${hasRoute ? '<div id="rtMap" class="map"></div>' : ''}
    <button class="btn big" id="rtDid">✓ We did this walk</button>
    <button class="btn big" id="rtTimer">⏱️ Start timer for this route</button>
    ${hasRoute ? '<button class="btn ghost big" id="rtGo">📡 Walk it with GPS</button>' : ''}
    ${pics.length ? `<h2>Photos from this walk</h2><div class="strip">${pics.map(thumbBtn).join('')}</div>` : ''}
    ${s.done.length ? `<h2>History</h2><ul class="list">${s.done.slice(0, 10).map(w => `<li data-walk="${esc(w.id)}" style="cursor:pointer"><span class="what"><b>${w.minutes} min</b><span class="who">${fmtDate(w.ts)} · ${fmtTime(w.ts)} · ${esc(w.by)}</span></span>›</li>`).join('')}</ul>` : ''}
    <div class="row" style="margin-top:8px">${hasRoute ? mapsLink(r.route) : ''}<button class="btn ghost danger" id="rtDel">Remove from Our walks</button></div>`);
  $('rtName').onchange = () => { const n = $('rtName').value.trim(); if (n) { addEntry(Object.assign({}, r, { name: n })); toast('Renamed'); } };
  $('rtDid').onclick = () => openLogRoute(id);
  if ($('rtGo')) $('rtGo').onclick = () => beginWalk(id, 'gps');
  $('rtTimer').onclick = () => beginWalk(id, 'timer');
  $('rtDel').onclick = () => {
    if (!confirm(`Remove "${r.name}" from Our walks? Past walks are kept.`)) return;
    delete entries[id]; save('stella.entries', entries); if (fb) fb.famRef.collection('entries').doc(id).delete().catch(() => {});
    closeModal(); render(); toast('Removed');
  };
  if (hasRoute && typeof L !== 'undefined') {
    modalMap = L.map('rtMap', { zoomControl: false, attributionControl: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(modalMap);
    const ln = L.polyline(r.route, { color: '#4b5320', weight: 5 }).addTo(modalMap);
    L.circleMarker(r.route[0], { radius: 6, color: '#fff', fillColor: '#4b5320', fillOpacity: 1, weight: 2 }).addTo(modalMap);
    modalMap.fitBounds(ln.getBounds(), { padding: [24, 24] });
    setTimeout(() => modalMap && modalMap.invalidateSize(), 200);
  }
}
function openLogRoute(id) {
  const r = entries[id]; if (!r) return;
  const usual = routeStats(r).usual || 30;
  const start = new Date(Date.now() - usual * 60000);
  const local = new Date(start.getTime() - start.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  openModal(`<h2>✓ ${esc(r.name)}</h2>
    <p class="hint">Check the details and tap Save. The route${r.km ? ` and distance (${r.km.toFixed(2)} km)` : ''} are filled in for you.</p>
    <div class="form-grid">
      <label>Started at <input id="lgWhen" type="datetime-local" value="${local}"></label>
      <label>Minutes <input id="lgMin" type="number" min="1" inputmode="numeric" value="${usual}"></label>
    </div>
    <button class="btn big" id="lgSave">Save walk</button>`);
  $('lgSave').onclick = () => {
    const minutes = parseInt($('lgMin').value, 10), ts = new Date($('lgWhen').value).getTime();
    if (!(minutes > 0) || !ts) return toast('Check the time and minutes');
    addEntry({ type: 'walk', ts, minutes, km: r.km || 0, route: r.route || [], routeId: id });
    closeModal(); toast(`⭐ ${r.name} saved: ${minutes} min`);
  };
}

// ---------- boot camp (training) ----------
const T = window.TRAINING;
let drillSkill = null;   // skill open in the Drill tab, or null for the overview
const trainProg = id => entries['train-' + id] || { done: [] };
const DEFAULT_STYLE = { name: 'games', recall: 'games', down: 'lure', surprise: 'games' };
const skillStyle = id => (settings.trainStyle && settings.trainStyle[id]) || DEFAULT_STYLE[id] || 'lure';
const MOODS = { 1: '😫 Hard work', 2: '😐 Getting there', 3: '🤩 Nailed it' };
const DRILL_QUIPS = ['Drill logged. Drop and give me 20… salmon pieces.', 'Session logged. Good effort, recruit.',
  'Logged. She may not have listened, but YOU did great.', 'Logged. Selective hearing: slightly less selective.'];
const GOAL_QUIPS = ['🎖️ Goal passed! Outstanding, soldier.', '🎖️ Objective secured. Salmon rations authorised.', '🎖️ Box ticked. HQ is mildly impressed.'];
const sessionsFor = id => list('session').filter(s => !id || s.skill === id);
function sessLi(x) {
  const s = T && T.skills.find(k => k.id === x.skill);
  return li(x, `🎯 <b>${esc(s ? s.name : x.skill)}</b> · ${x.mins} min · ${MOODS[x.mood] || ''}${x.note ? `<span class="who">“${esc(x.note)}”</span>` : ''}`);
}
function renderDrill() {
  if (!T) return;
  $('drillBadges').innerHTML = T.badges.map(b => `<div class="badge"><span>${b.icon}</span><div><b>🏅 ${esc(b.name)}</b><small>${esc(b.note)}</small></div></div>`).join('');
  $('skillGrid').innerHTML = T.skills.map(s => {
    const done = trainProg(s.id).done.length, total = s.goals.length;
    const week = sessionsFor(s.id).filter(x => x.ts >= Date.now() - 7 * DAY).length;
    return `<button class="skill" data-skill="${s.id}"><span class="skill-ic">${s.icon}</span><b>${esc(s.name)}</b>
      <div class="bar"><i style="width:${Math.round(done / total * 100)}%"></i></div>
      <small>${done === total ? '🏅 Mastered!' : `${done}/${total} goals`} · ${week} drill${week === 1 ? '' : 's'} this week</small></button>`;
  }).join('');
  $('skillGrid').querySelectorAll('[data-skill]').forEach(b => b.onclick = () => openSkill(b.dataset.skill));
  $('drillRules').innerHTML = T.rules.map(r => `<li>${r}</li>`).join('');
  $('drillCues').innerHTML = T.cues.map(([w, m]) => `<tr><td><b>${esc(w)}</b></td><td>${esc(m)}</td></tr>`).join('');
  $('drillSources').innerHTML = T.sources.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(n)} ↗</a></li>`).join('');
  $('drillLog').innerHTML = sessionsFor().slice(0, 15).map(sessLi).join('') || '<li>No drills logged yet. Pick a skill above to start.</li>';
  if (drillSkill) renderSkill();
}
function openSkill(id) {
  const s = T.skills.find(k => k.id === id); if (!s) return;
  drillSkill = id;
  $('drillHome').classList.add('hidden'); $('drillSkill').classList.remove('hidden');
  $('drillSkill').innerHTML = `
    <button class="btn ghost" id="skBack">← All skills</button>
    <div class="card"><h2>${s.icon} ${esc(s.name)}</h2>
      <p class="cue">Cue: <b>${esc(s.cue)}</b></p><p class="why">${s.why}</p>
      <div class="bar big"><i id="skBar"></i></div><small id="skProg"></small></div>
    <div class="card"><h2>Choose your style</h2><div class="chips" id="skStyles"></div><p class="hint" id="skStyleBlurb"></p>
      <h3 class="sub">How to train it</h3><ol class="steps-list" id="skSteps"></ol></div>
    <div class="card"><h2>🎯 Goals</h2>
      <p class="hint">Tick a goal when she gets it right about 8 times out of 10. Work on the first unticked one; if she struggles, go back a step.</p>
      <ul class="goals" id="skGoals"></ul></div>
    <div class="card"><h2>💡 Top tips</h2><ul class="tips">${s.tips.map(t => `<li>${t}</li>`).join('')}</ul>
      <h3 class="sub">🚫 Avoid</h3><ul class="tips avoid">${s.avoid.map(t => `<li>${t}</li>`).join('')}</ul></div>
    <div class="card"><h2>📝 Log a drill session</h2>
      <div class="form-grid">
        <label>Minutes <input id="skMin" type="number" min="1" value="5" inputmode="numeric"></label>
        <label>How did it go? <select id="skMood"><option value="3">🤩 Nailed it</option><option value="2" selected>😐 Getting there</option><option value="1">😫 Hard work</option></select></label>
      </div>
      <input id="skNote" placeholder="Notes (optional), e.g. came from the kitchen 4 out of 5" maxlength="140">
      <button class="btn big" id="skLog">Log session</button>
      <ul class="list" id="skSessions"></ul></div>`;
  $('skBack').onclick = closeSkill;
  $('skLog').onclick = () => {
    const mins = parseInt($('skMin').value, 10) || 5;
    addEntry({ type: 'session', ts: Date.now(), skill: id, mins, mood: +$('skMood').value, note: $('skNote').value.trim() });
    $('skNote').value = ''; toast(pick(DRILL_QUIPS));
  };
  render(); window.scrollTo(0, 0);
}
function renderSkill() {
  const s = T.skills.find(k => k.id === drillSkill); if (!s || !$('skGoals')) return;
  const st = skillStyle(s.id), done = new Set(trainProg(s.id).done);
  $('skStyles').innerHTML = Object.entries(T.styles).map(([k, v]) => `<button class="chip ${k === st ? 'active' : ''}" data-style="${k}">${v.icon} ${v.name}</button>`).join('');
  $('skStyleBlurb').textContent = T.styles[st].blurb;
  $('skSteps').innerHTML = s.methods[st].map(x => `<li>${x}</li>`).join('');
  const next = s.goals.findIndex((_, i) => !done.has(i));
  $('skGoals').innerHTML = s.goals.map((g, i) => `<li class="${done.has(i) ? 'done' : ''} ${i === next ? 'next' : ''}" data-goal="${i}">
    <span class="tick">${done.has(i) ? '✓' : i + 1}</span><span>${esc(g)}${i === next ? ' <em>← working on this</em>' : ''}</span></li>`).join('');
  $('skBar').style.width = Math.round(done.size / s.goals.length * 100) + '%';
  $('skProg').textContent = `${done.size} of ${s.goals.length} goals passed` + (done.size === s.goals.length ? ' · 🏅 MASTERED!' : '');
  $('skSessions').innerHTML = sessionsFor(s.id).slice(0, 8).map(sessLi).join('');
  $('skStyles').querySelectorAll('[data-style]').forEach(b => b.onclick = () => {
    settings.trainStyle = Object.assign({}, settings.trainStyle, { [s.id]: b.dataset.style }); saveSettings();
  });
  $('skGoals').querySelectorAll('[data-goal]').forEach(el => el.onclick = () => {
    const i = +el.dataset.goal, d = new Set(trainProg(s.id).done), had = d.has(i);
    had ? d.delete(i) : d.add(i);
    addEntry({ id: 'train-' + s.id, type: 'train', skill: s.id, ts: Date.now(), done: [...d].sort((a, b) => a - b) });
    if (!had) toast(d.size === s.goals.length ? `🏅 ${s.name}: MASTERED! Promotion incoming.` : pick(GOAL_QUIPS));
  });
}
function closeSkill() { drillSkill = null; $('drillSkill').classList.add('hidden'); $('drillHome').classList.remove('hidden'); render(); window.scrollTo(0, 0); }

// ---------- food ----------
$('fAdd').onclick = () => {
  const grams = parseInt($('fLog').value, 10);
  if (!(grams > 0)) return toast('Enter grams');
  addEntry({ type: 'meal', ts: Date.now(), grams }); $('fLog').value = ''; toast(pick(QUIPS.meal));
};
$('fMealBtn').onclick = () => { addEntry({ type: 'meal', ts: Date.now(), grams: Math.round(foodPlan().perMeal) }); toast(pick(QUIPS.meal)); };

// ---------- settings ----------
function fillSettings() {
  $('sKcal').value = settings.kcal; $('sTopKcal').value = settings.topperKcal; $('sTopPct').value = settings.topperPct;
  $('sTopPctOut').textContent = settings.topperPct + '%'; $('sMeals').value = settings.meals; $('sFactor').value = String(settings.factor);
  $('sTarget').value = settings.target; $('sBirth').value = settings.birth; $('sName').value = me;
  const cfg = load('stella.fb', null); $('sFamily').value = cfg ? cfg.family : '';
}
$('sTopPct').oninput = () => { $('sTopPctOut').textContent = $('sTopPct').value + '%'; settings.topperPct = $('sTopPct').value; render(); };
[['sKcal', 'kcal'], ['sTopKcal', 'topperKcal'], ['sTopPct', 'topperPct'], ['sMeals', 'meals'], ['sFactor', 'factor'], ['sTarget', 'target'], ['sBirth', 'birth']].forEach(([id, key]) =>
  $(id).onchange = () => { settings[key] = $(id).value; saveSettings(); });
$('sName').onchange = () => {
  const n = $('sName').value.trim(); if (!n) { $('sName').value = me; return toast('A soldier needs a name'); }
  me = n; save('stella.name', me);
  if (meId && members[meId]) saveMember(Object.assign({}, members[meId], { name: me, ts: Date.now() }));
  toast('Name changed. HQ has updated your file, ' + me + '.');
};

$('sExport').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ settings, entries }, null, 1)], { type: 'application/json' }));
  a.download = `stella-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
};
$('sImport').onchange = async ev => {
  try {
    const data = JSON.parse(await ev.target.files[0].text());
    Object.assign(settings, data.settings || {}); saveSettings();
    Object.values(data.entries || {}).forEach(e => addEntry(e));
    fillSettings(); toast('Imported');
  } catch { toast("Couldn't read that file"); }
};

// ---------- family sync (Firebase Firestore) ----------
function parseConfig(text) {
  // Accepts plain JSON or the JS snippet Firebase shows ("const firebaseConfig = { apiKey: "..." }").
  const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error('No config found');
  const json = m[0].replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}');
  const cfg = JSON.parse(json);
  if (!cfg.apiKey || !cfg.projectId) throw new Error('Config needs apiKey and projectId');
  return cfg;
}
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }

// The family's Firebase project. This web config is designed by Firebase to be public (it only
// says which project to talk to); access is limited by the Firestore rules, and Stella's data
// lives under a hard-to-guess family code that is never stored in this code.
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDHklrdAyOQiM0WRhhd0kPfeUqUrSBeCoY',
  authDomain: 'stella-a039a.firebaseapp.com',
  projectId: 'stella-a039a',
  storageBucket: 'stella-a039a.firebasestorage.app',
  messagingSenderId: '792825499767',
  appId: '1:792825499767:web:64073acd103a00885db672',
};
const cleanFamily = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
const familyLink = fam => location.origin + location.pathname + '#join=' + encodeURIComponent(fam);

async function connect(cfg) {
  const status = $('syncStatus');
  status.textContent = 'Connecting…';
  try {
    if (!window.firebase) {
      await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
      await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js');
    }
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg.config || FIREBASE_CONFIG);
    const db = app.firestore();
    try { db.settings({ ignoreUndefinedProperties: true }); } catch {}
    try { await db.enablePersistence({ synchronizeTabs: true }); } catch {}
    const famRef = db.collection('families').doc(cfg.family);
    // Push anything this phone logged before it joined, once only. After that Firestore
    // queues offline changes itself, and re-uploading would bring back things others deleted.
    const flag = 'stella.uploaded.' + cfg.family;
    if (!load(flag, false)) {
      const batch = db.batch(); Object.values(entries).forEach(e => batch.set(famRef.collection('entries').doc(e.id), toRemote(e), { merge: true }));
      await batch.commit();
      for (const p of Object.values(photos)) {
        await famRef.collection('photos').doc(p.id).set(p);
        const full = await idb.get('full', p.id).catch(() => null);
        if (full) await famRef.collection('photoFull').doc(p.id).set({ data: full });
      }
      save(flag, true);
    }
    // One-off repair: walks with routes failed to sync before routes were encoded. Send this phone's copies up again.
    if (!load('stella.resync2.' + cfg.family, false)) {
      try {
        const batch = db.batch(); Object.values(entries).forEach(e => batch.set(famRef.collection('entries').doc(e.id), toRemote(e), { merge: true }));
        await batch.commit(); save('stella.resync2.' + cfg.family, true);
      } catch (err) { console.warn('resync', err); }
    }
    fb = { db, famRef };
    famRef.collection('entries').onSnapshot(snap => {
      entries = {}; snap.forEach(d => { entries[d.id] = fromRemote(d.data()); });
      save('stella.entries', entries); render(); maybeNotify();
    }, err => { status.textContent = 'Sync error: ' + err.message; status.classList.remove('on'); });
    famRef.collection('photos').onSnapshot(snap => {
      const remote = {}; snap.forEach(d => { remote[d.id] = d.data(); });
      Object.keys(photos).forEach(id => { if (!remote[id]) { idb.del('photos', id); idb.del('full', id); } });
      Object.values(remote).forEach(p => { const l = photos[p.id]; if (!l || l.caption !== p.caption) idb.put('photos', p.id, p); });
      photos = remote; renderPhotos(); render();
    });
    // The unit (family members and their ID photos) and Stella's photo.
    if (meId && members[meId]) famRef.collection('members').doc(meId).set(members[meId]).catch(() => {});
    if (dogPhoto && !load('stella.dogPhotoSynced.' + cfg.family, false)) {
      famRef.collection('meta').doc('stella').set({ photo: dogPhoto, ts: Date.now(), by: me }).then(() => save('stella.dogPhotoSynced.' + cfg.family, true)).catch(() => {});
    }
    famRef.collection('members').onSnapshot(snap => {
      snap.forEach(d => { members[d.id] = d.data(); });
      save('stella.members', members); renderUnit(); render(); checkEnlist();
    });
    famRef.collection('meta').doc('stella').onSnapshot(d => {
      const p = d.data()?.photo; if (p && p !== dogPhoto) { dogPhoto = p; save('stella.dogPhoto', p); applyDogPhoto(); }
    });
    famRef.onSnapshot(d => { const s = d.data()?.settings; if (s) { settings = Object.assign({}, DEFAULTS, s); save('stella.settings', settings); fillSettings(); render(); } });
    status.textContent = `Shared with family · ${cfg.family}`; status.classList.add('on');
  } catch (err) {
    fb = null; status.textContent = 'Not synced: ' + err.message; status.classList.remove('on');
  }
}
function joinFamily(family) {
  const prev = load('stella.fb', null);
  save('stella.fb', { family });
  // Switching families needs a fresh start of the database connection.
  if (prev && prev.family !== family && fb) { location.reload(); return; }
  if (!fb) connect({ family }).then(() => toast(fb ? '🎖️ Joined the family unit!' : 'Could not connect. Check your internet'));
}
$('sConnect').onclick = () => {
  const family = cleanFamily($('sFamily').value);
  if (family.length < 8) return toast('Family code looks too short. Check the link you were sent');
  joinFamily(family);
};
$('sShare').onclick = async () => {
  const cfg = load('stella.fb', null);
  if (!cfg) return toast('Join the family first, then share');
  const link = familyLink(cfg.family);
  if (navigator.share) { try { await navigator.share({ title: 'Stella app', text: "Join Inter\"Stella\" Supernova's unit! Open this on your phone:", url: link }); return; } catch {} }
  try { await navigator.clipboard.writeText(link); toast('Link copied. Send it to the family'); } catch { prompt('Copy this link:', link); }
};

// ---------- the unit: everyone's ID photo, and Stella's ----------
const slug = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'recruit';
function memberFor(e) {
  if (e.byId && members[e.byId]) return members[e.byId];
  const n = String(e.by || '').toLowerCase();
  return Object.values(members).find(m => m.name && m.name.toLowerCase() === n);
}
function avatarHtml(e, cls = 'av') {
  const m = memberFor(e);
  if (m && m.photo) return `<img class="${cls}" src="${esc(m.photo)}" alt="${esc(m.name)}">`;
  return `<span class="${cls} av-none">${esc(String(e.by || '?').trim().slice(0, 1).toUpperCase() || '?')}</span>`;
}
// Square, centre-cropped photo, small enough to sync cheaply.
async function squarePhoto(file, size, q) {
  const img = await readImage(file);
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  const c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
  URL.revokeObjectURL(img.src);
  return c.toDataURL('image/jpeg', q);
}
function saveMember(m) {
  members[m.id] = m; save('stella.members', members);
  if (fb) { try { fb.famRef.collection('members').doc(m.id).set(m).catch(() => {}); } catch {} }
  renderUnit(); render();
}
function applyDogPhoto() { document.querySelectorAll('.dog-photo').forEach(i => { i.src = dogPhoto || 'stella.jpg'; }); }
function renderUnit() {
  const mine = members[meId];
  if ($('meAvatar')) { $('meAvatar').src = (mine && mine.photo) || 'stella.jpg'; $('meName').textContent = me || 'Unknown recruit'; }
  if ($('unitList')) $('unitList').innerHTML = Object.values(members).sort((a, b) => a.name.localeCompare(b.name)).map(m =>
    `<div class="unit-m"><img src="${esc(m.photo || 'stella.jpg')}" alt=""><span>${esc(m.name)}${m.id === meId ? ' (you)' : ''}</span></div>`).join('') ||
    '<p class="hint">No one yet.</p>';
}
document.querySelectorAll('.dogPhotoIn').forEach(inp => inp.onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try {
    dogPhoto = await squarePhoto(f, 480, 0.82); save('stella.dogPhoto', dogPhoto); applyDogPhoto();
    if (fb) { try { fb.famRef.collection('meta').doc('stella').set({ photo: dogPhoto, ts: Date.now(), by: me }).catch(() => {}); } catch {} }
    toast("📸 New ID photo filed. Looking sharp, Stella.");
  } catch { toast("Couldn't read that photo"); }
});
$('mePhotoIn').onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try {
    const photo = await squarePhoto(f, 200, 0.78);
    if (!meId) { meId = slug(me); save('stella.meId', meId); }
    saveMember(Object.assign({ id: meId, name: me }, members[meId], { photo, ts: Date.now() }));
    toast('📸 New ID photo filed. Very handsome. Very official.');
  } catch { toast("Couldn't read that photo"); }
};

// Enlistment orders: everyone must report with a name AND a photo. There is no way out.
let enPhoto = '';
function checkEnlist() {
  if (!meId && me && members[slug(me)]) { meId = slug(me); save('stella.meId', meId); }
  const ok = me && meId && members[meId] && members[meId].photo;
  if (ok) { if (!$('enlist').classList.contains('hidden')) { $('enlist').classList.add('hidden'); document.body.style.overflow = ''; } return; }
  if (!$('enlist').classList.contains('hidden')) return;
  $('enName').value = me || '';
  $('enlist').classList.remove('hidden'); document.body.style.overflow = 'hidden';
  enCheck();
}
function enCheck() {
  const n = $('enName').value.trim();
  $('enGo').disabled = !(n && enPhoto);
  $('enHint').textContent = !enPhoto && !n ? 'Photo and name both required. Stella is watching.'
    : !enPhoto ? 'Now the ID photo, soldier. A selfie will do.' : !n ? 'And your name. We need to know who to blame.' : 'Looking good. Report for duty!';
}
$('enName').oninput = enCheck;
$('enCam').onchange = $('enPick').onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try {
    enPhoto = await squarePhoto(f, 200, 0.78);
    $('enPreview').src = enPhoto; $('enPreview').classList.remove('hidden'); $('enPh').classList.add('hidden');
  } catch { toast("Couldn't read that photo. Try another"); }
  enCheck();
};
$('enGo').onclick = () => {
  const name = $('enName').value.trim(); if (!name || !enPhoto) return;
  me = name; save('stella.name', me);
  if (!meId) { meId = slug(name); save('stella.meId', meId); }
  saveMember({ id: meId, name, photo: enPhoto, ts: Date.now() });
  fillSettings();
  $('enlist').classList.add('hidden'); document.body.style.overflow = '';
  toast(`🎖️ Welcome to the unit, ${name}. Stella will see you now.`);
};

// ---------- boot ----------
if (location.hash.startsWith('#join=') || location.hash.startsWith('#setup=')) {
  try {
    const family = location.hash.startsWith('#join=')
      ? cleanFamily(decodeURIComponent(location.hash.slice(6)))
      : cleanFamily(JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(7))))).family);
    if (family.length >= 8) {
      save('stella.fb', { family });
      setTimeout(() => toast('🎖️ Welcome to the unit!'), 1500);
    }
  } catch {}
  history.replaceState(null, '', location.pathname);
}
fillSettings(); applyDogPhoto(); renderUnit(); render(); renderPhotos(); checkEnlist();
if (walk) {
  // A patrol was running when the app closed: carry on where it left off.
  if (!walk.mode) walk.mode = 'gps';
  showTab('walks'); showPatrol();
  if (walk.mode === 'gps') startTracking(); else startTimer();
  if (walk.endAt) setTimeout(openFinish, 400);
  else toast(`⏱️ Patrol still under way: ${Math.floor((Date.now() - walk.start) / 60000)} min so far`);
} else showPatrol();
navigator.storage?.persist?.().catch(() => {});
idb.all('photos').catch(() => []).then(list => {
  (list || []).forEach(p => { photos[p.id] = p; });
  renderPhotos(); render();
  const saved = load('stella.fb', null); if (saved) connect(saved);
});
// ---------- "new orders from HQ": what's new after an update ----------
const APP_VERSION = '2026.12.01-9';
const WHATS_NEW = [
  "<b>📋 Enlistment orders:</b> every recruit must now report with a name and an ID photo. No photo, no entry. Non-negotiable.",
  "<b>Your face on everything you log:</b> weigh-ins, patrols, rations, baths, drills and photos. No more \"who fed her twice?\" mysteries.",
  "<b>Stella's photo can be changed:</b> tap the 📷 on her ID card (or go to ⚙ HQ). The whole unit sees the new one.",
  "<b>The unit:</b> see everyone who's reported for duty in ⚙ HQ.",
];
function showWhatsNew() {
  openModal(`<h2>📯 New orders from HQ</h2>
    <p class="orders"><b>Attention!</b> Following a relentless barrage of moaning from you bloody users making stupid complaints, HQ has been forced to make the following changes. Here are the solutions, you ungrateful lot:</p>
    <ul class="news">${WHATS_NEW.map(x => `<li>${x}</li>`).join('')}</ul>
    <p class="hint"><b>Any other improvement suggestions:</b> put them on a stamped addressed envelope and post them to someone who gives a damn.</p>
    <button class="btn big" id="wnOk">🎖️ Yes, Sergeant!</button>`);
  $('wnOk').onclick = closeModal;
}
if (load('stella.version', null) !== APP_VERSION) {
  if (RETURNING) setTimeout(() => {
    if (!walk || !walk.endAt) showWhatsNew();
    if ('Notification' in window && Notification.permission === 'granted') notify('📯 New orders from HQ', 'The moaning has been dealt with. Open the app for details. Dismissed!', 'update');
  }, 1200);
  save('stella.version', APP_VERSION);
}
// Updates install themselves: the app always fetches the latest version when online. If one lands
// while the app is already open, offer a one-tap reload.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(reg => {
    maybeNotify();
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw && nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          const b = document.createElement('div');
          b.className = 'banner update-banner';
          b.innerHTML = '📯 New orders from HQ have arrived. <button>Update now</button>';
          b.querySelector('button').onclick = () => location.reload();
          document.querySelector('main').prepend(b);
        }
      });
    });
    setInterval(() => reg.update().catch(() => {}), 30 * 60000);
  }).catch(() => {});
}
})();
