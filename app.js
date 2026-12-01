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
function agoText(ts) { const d = Math.floor((startOfDay() - startOfDay(ts)) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; }

// ---------- state ----------
const DEFAULTS = { kcal: 370, meals: 2, factor: 1.8, target: '', birth: '2025-10-01' };
let settings = Object.assign({}, DEFAULTS, load('stella.settings', {}));
let entries = load('stella.entries', {});           // id -> entry
let me = load('stella.name', '');
let fb = null;                                     // { db, famRef } when connected

// Seed with the weight from Stella's card (fixed id, so phones never duplicate it).
if (!Object.keys(entries).length) {
  entries['seed-2026-11-25'] = { id: 'seed-2026-11-25', type: 'weight', kg: 10.3, ts: new Date(2026, 10, 25, 9).getTime(), by: "Stella's card" };
  save('stella.entries', entries);
}

const list = type => Object.values(entries).filter(e => e.type === type).sort((a, b) => b.ts - a.ts);

function addEntry(e) {
  e.id = e.id || uid(); e.by = e.by || me || 'Someone';
  entries[e.id] = e; save('stella.entries', entries); render();
  if (fb) fb.famRef.collection('entries').doc(e.id).set(e).catch(err => toast('Sync failed: ' + err.message));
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
  const kg = currentKg();
  const rer = 70 * Math.pow(kg, 0.75);               // resting energy requirement
  const mer = rer * Number(settings.factor);          // daily energy requirement
  const grams = mer / Number(settings.kcal) * 100;
  return { kg, rer, mer, grams, perMeal: grams / Number(settings.meals) };
}

// ---------- tabs ----------
function showTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  window.scrollTo(0, 0);
  if (name === 'walks') setTimeout(initMap, 50);
  render();
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => showTab(b.dataset.go));

// ---------- charts ----------
const charts = {};
const chartFont = { family: 'Montserrat, system-ui', size: 11 };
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
  const datasets = [{ label: 'Weight (kg)', data, borderColor: '#4f7a5a', backgroundColor: 'rgba(79,122,90,.15)',
    fill: true, tension: .3, pointRadius: 5, pointBackgroundColor: '#4f7a5a' }];
  if (settings.target) datasets.push({ label: 'Target', data: keys.map(() => Number(settings.target)),
    borderColor: '#c7793a', borderDash: [6, 4], pointRadius: 0, fill: false });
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
    datasets: [{ label: 'Minutes', data: mins, backgroundColor: keys.map((k, i) => i === 7 ? '#4f7a5a' : '#a4bea0'), borderRadius: 6 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { font: chartFont } }, x: { ticks: { font: chartFont } } } } });
}

// ---------- render ----------
function li(e, text, extra = '') {
  return `<li><span class="what">${text}<span class="who">${fmtDate(e.ts)} · ${fmtTime(e.ts)} · ${esc(e.by)}</span></span>${extra}<button class="del" data-del="${esc(e.id)}" aria-label="Delete">✕</button></li>`;
}
function mapsLink(route) {
  if (!route || route.length < 2) return '';
  const p = ([a, b]) => `${a},${b}`;
  const n = Math.min(8, route.length - 2);
  const wps = Array.from({ length: n }, (_, i) => route[Math.round((i + 1) * (route.length - 1) / (n + 1))]).map(p).join('|');
  const url = `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${p(route[0])}&destination=${p(route[route.length - 1])}` + (wps ? `&waypoints=${encodeURIComponent(wps)}` : '');
  return `<a href="${url}" target="_blank" rel="noopener">Google Maps ↗</a>`;
}
function walkText(w) { return `🦮 <b>${w.minutes} min</b>${w.km ? ` · ${w.km.toFixed(2)} km` : ''}${w.source === 'google' ? '<span class="tag">from Google</span>' : ''}`; }

function render() {
  const weights = list('weight'), walks = list('walk'), meals = list('meal');
  const plan = foodPlan();
  const lastW = weights[0];
  const overdue = !lastW || Date.now() - lastW.ts > 7 * DAY;

  // home
  $('reminderBanner').classList.toggle('hidden', !overdue);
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
  const recent = Object.values(entries).sort((a, b) => b.ts - a.ts).slice(0, 6);
  $('hRecent').innerHTML = recent.map(e =>
    e.type === 'weight' ? li(e, `⚖️ Weighed <b>${e.kg.toFixed(1)} kg</b>`) :
    e.type === 'walk' ? li(e, walkText(e)) : li(e, `🥣 Ate <b>${e.grams} g</b>`)).join('') || '<li>Nothing yet.</li>';

  // weight
  $('wList').innerHTML = weights.map(w => li(w, `<b>${w.kg.toFixed(1)} kg</b>`)).join('');
  // walks
  $('walkList').innerHTML = walks.map(w => li(w, walkText(w), mapsLink(w.route))).join('') || '<li>No walks yet.</li>';
  // food
  $('fGrams').textContent = target;
  $('fMeals').innerHTML = Array.from({ length: Number(settings.meals) }, (_, i) =>
    `<div class="meal"><b>${Math.round(plan.perMeal)} g</b><span>Meal ${i + 1}</span></div>`).join('');
  $('fCalc').innerHTML = `How it's worked out, for Stella at <b>${plan.kg.toFixed(1)} kg</b> (latest weigh-in):<br>
    Resting energy = 70 × ${plan.kg.toFixed(1)}<sup>0.75</sup> = <b>${Math.round(plan.rer)} kcal</b><br>
    × ${settings.factor} lifestyle = <b>${Math.round(plan.mer)} kcal a day</b><br>
    ÷ ${settings.kcal} kcal per 100 g = <b>${target} g a day</b><br>
    Treats count too: keep them under ~${Math.round(plan.mer * 0.1)} kcal a day (10%).`;
  $('fList').innerHTML = meals.filter(m => m.ts >= startOfDay()).map(m => li(m, `🥣 <b>${m.grams} g</b>`)).join('') || '<li>No meals logged today.</li>';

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
  addEntry({ type: 'weight', kg, ts }); $('wKg').value = ''; toast('Weight saved');
};
$('wIcs').onclick = () => {
  const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stella app//EN', 'BEGIN:VEVENT',
    `UID:stella-weigh-${Date.now()}@stella`, `DTSTAMP:${stamp}`, `DTSTART:${ymd}T090000`, 'DURATION:PT10M',
    'RRULE:FREQ=WEEKLY;BYDAY=SU', 'SUMMARY:Weigh Stella', 'DESCRIPTION:Weekly weigh-in - log it in the Stella app.',
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Weigh Stella', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'weigh-stella.ics'; a.click();
  toast('Open the file to add it to your calendar');
};
$('wNotif').onclick = async () => {
  if (!('Notification' in window)) return toast('Install the app to the home screen first');
  const p = await Notification.requestPermission();
  toast(p === 'granted' ? "You'll get a nudge when she's due" : 'Notifications not allowed');
  maybeNotify();
};
async function maybeNotify() {
  const lastW = list('weight')[0];
  if (lastW && Date.now() - lastW.ts <= 7 * DAY) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (load('stella.notified', 0) > Date.now() - DAY) return;
  save('stella.notified', Date.now());
  const reg = await navigator.serviceWorker?.getRegistration();
  const opts = { body: "It's been a week. Pop her on the scales!", icon: 'icon-192.png', tag: 'weigh' };
  reg ? reg.showNotification('Weigh Stella ⚖️', opts) : new Notification('Weigh Stella ⚖️', opts);
}

// ---------- walks / GPS ----------
let map, line, dot, watchId, timer, wakeLock;
let walk = load('stella.walk', null);  // in-progress walk survives a reload

function initMap() {
  if (map || typeof L === 'undefined') { map && map.invalidateSize(); return; }
  map = L.map('map', { zoomControl: false }).setView([51.5, -0.12], 15);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  line = L.polyline([], { color: '#4f7a5a', weight: 5 }).addTo(map);
  dot = L.circleMarker([0, 0], { radius: 8, color: '#fff', fillColor: '#4f7a5a', fillOpacity: 1, weight: 3 });
  setTimeout(() => map.invalidateSize(), 300);
  if (walk) { line.setLatLngs(walk.pts); if (walk.pts.length) map.setView(walk.pts[walk.pts.length - 1], 16); }
  else navigator.geolocation?.getCurrentPosition(p => map.setView([p.coords.latitude, p.coords.longitude], 16), () => {}, { timeout: 8000 });
}
function haversine([a1, o1], [a2, o2]) {
  const R = 6371, r = Math.PI / 180, dA = (a2 - a1) * r, dO = (o2 - o1) * r;
  const h = Math.sin(dA / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(dO / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function tick() {
  if (!walk) return;
  const s = Math.floor((Date.now() - walk.start) / 1000);
  $('liveTime').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  $('liveKm').textContent = walk.km.toFixed(2);
}
function onPos(p) {
  if (!walk || p.coords.accuracy > 40) return;   // ignore poor GPS fixes
  const pt = [+p.coords.latitude.toFixed(5), +p.coords.longitude.toFixed(5)];
  const last = walk.pts[walk.pts.length - 1];
  if (last) { const d = haversine(last, pt); if (d < 0.005) return; walk.km += d; }
  walk.pts.push(pt); save('stella.walk', walk);
  if (map) { line.setLatLngs(walk.pts); dot.setLatLng(pt).addTo(map); map.panTo(pt); }
  tick();
}
async function startTracking() {
  if (!navigator.geolocation) return toast('GPS not available on this device');
  watchId = navigator.geolocation.watchPosition(onPos, err => toast('GPS: ' + err.message), { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  timer = setInterval(tick, 1000); tick();
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
  $('walkBtn').textContent = '■ Finish walk'; $('walkBtn').classList.add('stop');
}
$('walkBtn').onclick = () => {
  if (!walk) {
    walk = { start: Date.now(), pts: [], km: 0 }; save('stella.walk', walk);
    if (line) line.setLatLngs([]);
    startTracking(); toast('Walk started. Have fun!');
    return;
  }
  navigator.geolocation.clearWatch(watchId); clearInterval(timer); wakeLock?.release?.(); wakeLock = null;
  const minutes = Math.max(1, Math.round((Date.now() - walk.start) / 60000));
  let route = walk.pts;
  if (route.length > 300) { const step = route.length / 300; route = Array.from({ length: 300 }, (_, i) => route[Math.floor(i * step)]).concat([walk.pts[walk.pts.length - 1]]); }
  addEntry({ type: 'walk', ts: walk.start, minutes, km: +walk.km.toFixed(2), route });
  walk = null; save('stella.walk', null);
  $('walkBtn').textContent = '▶ Start walk'; $('walkBtn').classList.remove('stop');
  $('liveTime').textContent = '00:00'; $('liveKm').textContent = '0.00';
  toast(`Walk saved: ${minutes} min`);
};
document.addEventListener('visibilitychange', async () => {
  if (walk && document.visibilityState === 'visible' && !wakeLock) { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
});
$('mAdd').onclick = () => {
  const minutes = parseInt($('mMin').value, 10);
  if (!(minutes > 0)) return toast('Enter the minutes walked');
  addEntry({ type: 'walk', ts: Date.now(), minutes, km: parseFloat($('mKm').value) || 0 });
  $('mMin').value = $('mKm').value = ''; toast('Walk saved');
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
    const i = gmWalks.indexOf(w), dupe = gmIsDupe(w);
    return `<li class="${dupe ? 'dupe' : ''}" data-gm="${i}"><input type="checkbox" ${w.pick && !dupe ? 'checked' : ''} ${dupe ? 'disabled' : ''}>
      <span class="what">🦮 <b>${w.minutes} min</b>${w.km ? ` · ${w.km.toFixed(2)} km` : ''}${dupe ? `<span class="tag">${dupe}</span>` : ''}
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
    addEntry({ id: gmId(w), type: 'walk', ts: w.start, minutes: w.minutes, km: w.km, route, source: 'google' });
  });
  toast(`Saved ${pick.length} walk${pick.length === 1 ? '' : 's'} from Google Maps`);
  gmWalks = []; $('gmResults').classList.add('hidden');
};

// ---------- food ----------
$('fAdd').onclick = () => {
  const grams = parseInt($('fLog').value, 10);
  if (!(grams > 0)) return toast('Enter grams');
  addEntry({ type: 'meal', ts: Date.now(), grams }); $('fLog').value = ''; toast('Meal saved');
};
$('fMealBtn').onclick = () => { addEntry({ type: 'meal', ts: Date.now(), grams: Math.round(foodPlan().perMeal) }); toast('Meal saved'); };

// ---------- settings ----------
function fillSettings() {
  $('sKcal').value = settings.kcal; $('sMeals').value = settings.meals; $('sFactor').value = String(settings.factor);
  $('sTarget').value = settings.target; $('sBirth').value = settings.birth; $('sName').value = me;
  const cfg = load('stella.fb', null); $('sFb').value = cfg ? JSON.stringify(cfg.config, null, 1) : ''; $('sFamily').value = cfg ? cfg.family : '';
}
[['sKcal', 'kcal'], ['sMeals', 'meals'], ['sFactor', 'factor'], ['sTarget', 'target'], ['sBirth', 'birth']].forEach(([id, key]) =>
  $(id).onchange = () => { settings[key] = $(id).value; saveSettings(); });
$('sName').onchange = () => { me = $('sName').value.trim(); save('stella.name', me); toast('Hi ' + (me || 'there') + '!'); };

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

async function connect(cfg) {
  const status = $('syncStatus');
  status.textContent = 'Connecting…';
  try {
    if (!window.firebase) {
      await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
      await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js');
    }
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg.config);
    const db = app.firestore();
    try { await db.enablePersistence({ synchronizeTabs: true }); } catch {}
    const famRef = db.collection('families').doc(cfg.family);
    fb = { db, famRef };
    // Push anything this phone logged before it was connected.
    const local = Object.values(entries);
    const batch = db.batch(); local.forEach(e => batch.set(famRef.collection('entries').doc(e.id), e, { merge: true }));
    await batch.commit();
    famRef.collection('entries').onSnapshot(snap => {
      entries = {}; snap.forEach(d => { entries[d.id] = d.data(); });
      save('stella.entries', entries); render(); maybeNotify();
    }, err => { status.textContent = 'Sync error: ' + err.message; status.classList.remove('on'); });
    famRef.onSnapshot(d => { const s = d.data()?.settings; if (s) { settings = Object.assign({}, DEFAULTS, s); save('stella.settings', settings); fillSettings(); render(); } });
    status.textContent = `Shared with family · ${cfg.family}`; status.classList.add('on');
  } catch (err) {
    fb = null; status.textContent = 'Not synced: ' + err.message; status.classList.remove('on');
  }
}
$('sConnect').onclick = () => {
  try {
    const family = ($('sFamily').value.trim() || 'stella-family').replace(/[^\w-]/g, '-');
    const cfg = { config: parseConfig($('sFb').value), family };
    save('stella.fb', cfg); connect(cfg).then(() => toast(fb ? 'Connected!' : 'Could not connect'));
  } catch (e) { toast(e.message); }
};
$('sShare').onclick = async () => {
  const cfg = load('stella.fb', null);
  if (!cfg) return toast('Connect first, then share');
  const link = location.origin + location.pathname + '#setup=' + btoa(unescape(encodeURIComponent(JSON.stringify(cfg))));
  if (navigator.share) { try { await navigator.share({ title: 'Stella app', text: "Open this to join Stella's app:", url: link }); return; } catch {} }
  try { await navigator.clipboard.writeText(link); toast('Link copied. Send it to the family'); } catch { prompt('Copy this link:', link); }
};

// ---------- boot ----------
if (location.hash.startsWith('#setup=')) {
  try {
    const cfg = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(7)))));
    save('stella.fb', cfg); history.replaceState(null, '', location.pathname);
    setTimeout(() => { if (!me) { showTab('settings'); toast("Connected! Now type your name"); } }, 1500);
  } catch {}
}
fillSettings(); render();
if (walk) { showTab('walks'); startTracking(); toast('Walk still going'); }
const saved = load('stella.fb', null); if (saved) connect(saved);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then(maybeNotify).catch(() => {});
})();
