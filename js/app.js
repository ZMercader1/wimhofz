import { Engine, plan, roundCfg } from './engine.js';
import { NATURE, TONES, MUSIC, GONGS, WH, BREATH_MUSICS, C_BREATH, C_APNEA, C_HOLD, C_OPEN, USER_ART, USER_GONG_COLOR } from './catalog.js';
import { LS, userSounds, uid } from './store.js';

const VERSION = '1.0.0';
const E = new Engine();
window.WIMHOFZ = E;

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = sec => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
const FMT = {
  s: v => (v < 60 ? `${v} s` : fmt(v)),
  sec1: v => `${(+v).toFixed(1)} s`,
  pct: v => `${v}%`,
  min: v => `${v} min`,
  tail: v => (v >= 100 ? 'Natural' : v <= 0 ? 'Seca' : `${v}%`),
};
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
const ease = p => 0.5 - 0.5 * Math.cos(Math.PI * clamp(p, 0, 1));

const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4" height="15" rx="1.2"/><rect x="14" y="4.5" width="4" height="15" rx="1.2"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>',
};
// Ondas de respiración en tinta: un círculo que se expande en anillos
const LOGO = `<svg class="enso" viewBox="0 0 100 100"><defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3ead8"/><stop offset="1" stop-color="#c9bda5"/></linearGradient></defs>
  <circle cx="50" cy="50" r="44" fill="none" stroke="#ede4d2" stroke-width="1" opacity=".18"/><circle cx="50" cy="50" r="36" fill="none" stroke="#ede4d2" stroke-width="1.6" opacity=".35"/>
  <path d="M63 22A28 28 0 1 0 77.5 42" fill="none" stroke="url(#eg)" stroke-width="7" stroke-linecap="round"/></svg>`;

// ---------- Datos ----------
const BED = (sound, vol = 45) => ({ sound, vol });
const R = apnea => ({ id: uid('r_'), apnea });

function base(extra) {
  return {
    id: uid('s_'), name: 'Nueva sesión', breaths: 30, inhale: 1.7, exhale: 1.5, tail: 70, recovery: 15,
    rounds: [R(30), R(60), R(90)], openEnd: false, openMax: 20, endFade: 15,
    breathClips: true, music: 'ola', musicVol: 45, bed: BED(null), apneaBed: BED('cuencos', 40), trans: 6,
    voices: true, countdown: true, releaseClip: true,
    gongs: { apnea: { on: true, type: 'wh-apnea', vol: 80 }, air: { on: true, type: 'wh-aire', vol: 80 } },
    vols: { breath: 80, voice: 80 }, prep: 10, master: 90,
    ...extra,
  };
}

function defaultSessions() {
  return [
    base({ id: 's_clasica', name: 'Clásica' }),
    base({
      id: 's_viaje', name: 'Viaje', rounds: [R(30), R(60), R(90)], openEnd: true,
      music: 'pasos', musicVol: 50, bed: BED('lluvia-bosque', 30), apneaBed: BED('m-meditacion', 50), trans: 8,
    }),
  ];
}

const state = {
  tab: 'home',
  sessions: LS.get('sessions', null) || defaultSessions(),
  history: LS.get('history', []),
  user: [],
  draft: null, draftOrig: null, editingId: null,
  pick: null, filter: 'all', auditions: new Set(),
  open: new Set(), prog: { from: 30, step: 30 },
  libVol: LS.get('libVol', {}),
};
const saveSessions = () => LS.set('sessions', state.sessions);
const saveHistory = () => LS.set('history', state.history);

// ---------- Metadatos de sonidos ----------
const userAmbients = () => state.user.filter(u => u.kind === 'ambient').map(u => ({ id: u.id, name: u.name, desc: `Tuyo · ${fmt(u.duration)}`, art: USER_ART, kind: 'user' }));
const userGongs = () => state.user.filter(u => u.kind === 'gong').map(u => ({ id: u.id, name: u.name, color: USER_GONG_COLOR }));
function soundMeta(id) {
  if (!id) return { id: null, name: 'Silencio', art: 'transparent' };
  return NATURE.find(s => s.id === id) || TONES.find(s => s.id === id) || MUSIC.find(s => s.id === id) || userAmbients().find(s => s.id === id)
    || { id, name: 'Sonido borrado', art: '#333' };
}
const gongMeta = t => GONGS.find(g => g.id === t) || userGongs().find(g => g.id === t) || { id: t, name: 'Gong borrado', color: '#666' };

async function loadUser() {
  try {
    const all = await userSounds.all();
    state.user = all.map(({ blob, ...m }) => m).sort((a, b) => a.created - b.created);
  } catch (e) { console.warn(e); state.user = []; }
  E.setUserMeta(state.user);
}

// ---------- Utilidades UI ----------
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200);
}
function paintRange(r) { r.style.setProperty('--v', ((r.value - r.min) / (r.max - r.min || 1)) * 100 + '%'); }
const paintRanges = root => root.querySelectorAll('input[type=range]').forEach(paintRange);

function render() {
  const v = $('#view');
  const ed = state.tab === 'edit';
  $('#tabs').hidden = ed;
  v.classList.toggle('no-tabs', ed);
  v.innerHTML = state.tab === 'lib' ? viewLib() : state.tab === 'diary' ? viewDiary() : ed ? viewEditor() : viewHome();
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
  paintRanges(v);
  if (ed) startTempoAnim(); else stopTempoAnim();
}

function go(tab) {
  if (tab !== state.tab) {
    E.previewStopAll(); E.breathStop();
    state.tab = tab; render(); window.scrollTo(0, 0);
  }
}

// ---------- Línea de tiempo ----------
const OPEN_W = 75;  // ancho visual de la apnea libre (en segundos)
function tlHTML(s, big) {
  const P = plan(s);
  const segs = P.segs.filter(g => g.kind !== 'intro' && g.kind !== 'release').map(g => {
    const col = g.kind === 'breath' ? C_BREATH : g.kind === 'hold' ? C_HOLD : g.open ? C_OPEN : C_APNEA;
    const w = g.open ? OPEN_W : g.end - g.start;
    const lab = !big ? '' : g.kind === 'breath' ? `${g.N}` : g.kind === 'apnea' ? (g.open ? '∞' : fmt(g.dur)) : '';
    return `<div class="tl-seg k-${g.kind}${g.open ? ' open' : ''}" style="flex:${w} 1 0;--pc:${col}">${lab ? `<span>${lab}</span>` : ''}</div>`;
  }).join('');
  return `<div class="tl ${big ? 'big' : 'mini'}"><div class="tl-track">${segs}</div></div>`;
}

const durText = s => { const P = plan(s); return `${fmt(P.D)}${P.open ? ' + libre' : ''}`; };

function refreshEditorTimeline() {
  const w = $('#tl-wrap'); if (!w) return;
  w.innerHTML = tlHTML(state.draft, true);
  $('#ed-total').innerHTML = `Duración <b>${durText(state.draft)}</b>`;
  const ti = $('#tempo-info'); if (ti) ti.innerHTML = tempoInfo(state.draft);
  document.querySelectorAll('[data-rsum]').forEach(el => { el.textContent = roundSum(state.draft, +el.dataset.rsum); });
}

// ---------- Inicio ----------
function viewHome() {
  const st = stats();
  const h = new Date().getHours();
  const greet = h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  return `<header class="hero">${LOGO}<span class="hanko">息</span><h1>WIM HOFZ</h1><p>${greet}${st.streak ? ` · ${st.streak} ${st.streak === 1 ? 'día' : 'días'} seguidos` : ''}</p></header>
    ${!standalone && isIOS ? `<div class="install">Para tenerla como app: toca <b>Compartir</b> y luego <b>Añadir a pantalla de inicio</b>.</div>` : ''}
    ${state.sessions.map(rowHTML).join('')}
    <button class="new-row" data-act="new">+ Nueva sesión</button>`;
}

function apneaList(s) {
  return s.rounds.map((r, i) => (roundCfg(s, i).open ? 'libre' : fmt(r.apnea))).join(' · ');
}

function rowHTML(s) {
  const nb = [...new Set(s.rounds.map((_, i) => roundCfg(s, i).breaths))].join('/');
  return `<article class="srow" data-act="edit" data-id="${s.id}">
    <div><div class="srow-h"><h3>${esc(s.name)}</h3><span class="dur">${durText(s)}</span></div>
      ${tlHTML(s, false)}
      <p class="srow-s">${s.rounds.length} ${s.rounds.length === 1 ? 'ronda' : 'rondas'} · ${nb} respiraciones<br>Apneas ${apneaList(s)}</p></div>
    <div class="srow-side"><button class="play-btn" data-act="play" data-id="${s.id}" aria-label="Empezar">${I.play}</button>
      <button class="more" data-act="more" data-id="${s.id}" aria-label="Más opciones">···</button></div>
  </article>`;
}

function openMore(id) {
  const s = findSession(id);
  openSheet(`<div class="sheet-h"><h3>${esc(s.name)}</h3><button class="icon-btn" data-act="sheet-close">${I.close}</button></div>
    <button class="menu-item" data-act="edit" data-id="${id}">Editar</button>
    <button class="menu-item" data-act="dup" data-id="${id}">Duplicar</button>
    <button class="menu-item danger" data-act="del" data-id="${id}">Borrar</button>`);
}

// ---------- Editor ----------
function rangeRow(label, path, min, max, step, f) {
  const v = getPath(state.draft, path) ?? min;
  return `<div class="row"><label>${label}</label><input class="grow" type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-bind="${path}" data-fmt="${f}"><output data-out="${path}">${FMT[f](v)}</output></div>`;
}

function stepper(path, v, d, min, max, shown, cls = '') {
  return `<div class="stepper ${cls}"><button data-act="step" data-path="${path}" data-d="${-d}" data-min="${min}" data-max="${max}">−</button><span>${shown ?? v}</span><button data-act="step" data-path="${path}" data-d="${d}" data-min="${min}" data-max="${max}">+</button></div>`;
}

const switchHTML = (path, on) => `<label class="switch"><input type="checkbox" data-check="${path}" ${on ? 'checked' : ''}><span></span></label>`;

function gongOptions(sel) {
  const opt = g => `<option value="${g.id}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)}</option>`;
  const ug = userGongs();
  return GONGS.map(opt).join('') + (ug.length ? `<optgroup label="Mis gongs">${ug.map(opt).join('')}</optgroup>` : '');
}

function gongRow(key, label, sub) {
  const g = state.draft.gongs[key], path = `gongs.${key}`;
  const body = g.on ? `<div class="gr-body">
      <select data-bind="${path}.type">${gongOptions(g.type)}</select>
      <button class="icon-btn sm" data-act="g-test" data-path="${path}" aria-label="Probar">${I.play}</button>
      <input type="range" min="0" max="100" value="${g.vol}" data-bind="${path}.vol">
    </div>` : '';
  return `<div class="gong-row ${g.on ? '' : 'off'}" style="--gc:${g.on ? gongMeta(g.type).color : 'transparent'}">
    <div class="gr-top"><span class="gdot"></span><span class="lbl">${label}<small>${sub}</small></span>${switchHTML(`${path}.on`, g.on)}</div>${body}</div>`;
}

// Un fondo (sonido + volumen) que se elige del catálogo
function bedHTML(path, spec) {
  const m = soundMeta(spec && spec.sound);
  const on = spec && spec.sound;
  return `<div class="bed"><button class="bed-pick" data-act="bed-pick" data-path="${path}"><span class="sw ${on ? '' : 'none'}" style="background:${m.art}"></span><b>${esc(m.name)}</b><i>Cambiar</i></button>
    ${on ? `<input type="range" min="0" max="100" value="${spec.vol}" data-bind="${path}.vol" aria-label="Volumen">` : ''}</div>`;
}

function tempoInfo(s) {
  const cyc = s.inhale + s.exhale;
  return `<b>${Math.round(600 / cyc) / 10}</b> respiraciones por minuto · ${s.breaths} ≈ ${fmt(s.breaths * cyc)}`;
}

const roundSum = (s, i) => {
  const c = roundCfg(s, i);
  return `${c.breaths} resp. · ${fmt(c.breaths * (s.inhale + s.exhale))}`;
};

function roundHTML(r, i, s) {
  const c = roundCfg(s, i);
  const custom = r.breaths != null || r.bed || r.apneaBed;
  const isOpen = state.open.has(r.id);
  const ov = (k, label, inner, inherited) => `<div class="ov"><div class="ov-h"><span>${label}</span>
      ${r[k] != null ? `<button class="link" data-act="ov-off" data-i="${i}" data-k="${k}">Igual que todas</button>` : `<button class="link" data-act="ov-on" data-i="${i}" data-k="${k}">Cambiar solo aquí</button>`}</div>
      ${r[k] != null ? inner : `<div class="inh">${inherited}</div>`}</div>`;
  return `<div class="round${c.open ? ' is-open' : ''}">
    <div class="ph-head"><span class="ph-num">${i + 1}</span><div class="r-t"><b>Ronda ${i + 1}</b><small data-rsum="${i}">${roundSum(s, i)}</small></div>
      <button class="icon-btn sm" data-act="r-dup" data-i="${i}" aria-label="Duplicar ronda">${I.copy}</button>
      ${s.rounds.length > 1 ? `<button class="icon-btn sm" data-act="r-del" data-i="${i}" aria-label="Borrar ronda">${I.close}</button>` : ''}</div>
    <div class="row"><label>Apnea</label>${c.open
      ? `<span class="open-tag">Libre · hasta que cojas aire</span>`
      : `${stepper(`rounds.${i}.apnea`, r.apnea, 15, 10, 600, fmt(r.apnea), 'wide-s')}`}</div>
    <button class="r-more" data-act="r-open" data-id="${r.id}">${isOpen ? 'Ocultar' : 'Personalizar esta ronda'}${custom && !isOpen ? ' · <span class="dot">personalizada</span>' : ''} ${isOpen ? '▴' : '▾'}</button>
    ${isOpen ? `<div class="r-panel">
      ${ov('breaths', 'Respiraciones', stepper(`rounds.${i}.breaths`, r.breaths, 5, 5, 80), `${s.breaths} (como todas)`)}
      ${ov('bed', 'Fondo al respirar', bedHTML(`rounds.${i}.bed`, r.bed), `${esc(soundMeta(s.bed.sound).name)} (como todas)`)}
      ${ov('apneaBed', 'Fondo en la apnea', bedHTML(`rounds.${i}.apneaBed`, r.apneaBed), `${esc(soundMeta(s.apneaBed.sound).name)} (como todas)`)}
    </div>` : ''}
  </div>`;
}

function viewEditor() {
  const d = state.draft;
  const mus = BREATH_MUSICS.map(m => `<button class="${d.music === m.id ? 'on' : ''}" data-act="music" data-m="${m.id ?? ''}">${m.name}</button>`).join('');
  return `<div class="ed-head"><button class="btn sm ghost" data-act="ed-back">‹ Volver</button><span class="t">${state.editingId ? 'Editar' : 'Nueva'} sesión</span><button class="btn sm gold" data-act="ed-save">Guardar</button></div>
    <input class="title-input" data-bind="name" value="${esc(d.name)}" placeholder="Nombre de la sesión">
    <div class="total" id="ed-total">Duración <b>${durText(d)}</b></div>
    <div id="tl-wrap">${tlHTML(d, true)}</div>
    <div class="legend"><span style="--pc:${C_BREATH}">Respiración</span><span style="--pc:${C_APNEA}">Apnea</span><span style="--pc:${C_HOLD}">Aguantar con aire</span>${d.openEnd ? `<span style="--pc:${C_OPEN}">Apnea libre</span>` : ''}</div>

    <h2 class="sec">Respiración</h2>
    <p class="note">Esto vale para todas las rondas. Si quieres que una ronda sea distinta, cámbiala abajo en su tarjeta.</p>
    <div class="row"><label>Respiraciones</label>${stepper('breaths', d.breaths, 5, 5, 80)}<span class="muted">por ronda</span></div>
    <div class="tempo">
      <div class="orb-wrap"><div class="orb" id="tempo-orb"></div><span class="orb-l" id="tempo-lbl">Coge aire</span></div>
      <p class="tempo-info" id="tempo-info">${tempoInfo(d)}</p>
      <div class="chips">${[['Lento', 2.2, 2.0], ['Medio', 1.7, 1.5], ['Rápido', 1.3, 1.1]].map(([n, a, b]) => `<button class="chip ${d.inhale === a && d.exhale === b ? 'on' : ''}" data-act="tempo" data-a="${a}" data-b="${b}">${n}</button>`).join('')}</div>
      ${rangeRow('Coger aire', 'inhale', 0.8, 4, 0.1, 'sec1')}
      ${rangeRow('Soltar aire', 'exhale', 0.8, 4, 0.1, 'sec1')}
      <button class="btn wide-sm ${E.breathPv ? 'on' : ''}" data-act="tempo-try" id="tempo-try">${E.breathPv ? 'Parar' : 'Escuchar el ritmo'}</button>
    </div>

    <h2 class="sec">Rondas</h2>
    ${d.rounds.map((r, i) => roundHTML(r, i, d)).join('')}
    <button class="add-line" data-act="r-add">+ Añadir ronda</button>
    <div class="prog">
      <span>Escalonar apneas: empieza en</span>${stepper('prog.from', state.prog.from, 15, 15, 600, fmt(state.prog.from), 'sm')}
      <span>y suma</span>${stepper('prog.step', state.prog.step, 15, 0, 300, fmt(state.prog.step), 'sm')}<span>por ronda</span>
      <button class="btn sm" data-act="prog-go">Aplicar</button>
    </div>
    <div class="card-sw">
      <div class="gr-top"><span class="lbl">Apnea libre en la última ronda<small>Al empezar la última apnea ya no suena ni voz ni gong. El fondo se queda sonando y tú coges aire cuando lo sientas. Al tocar la pantalla se guarda tu tiempo y todo se apaga despacio.</small></span>${switchHTML('openEnd', d.openEnd)}</div>
      ${d.openEnd ? `${rangeRow('Fundido final', 'endFade', 5, 60, 1, 's')}${rangeRow('Máximo', 'openMax', 5, 60, 5, 'min')}<div class="sub">Si no tocas nada, se apaga solo pasado este tiempo</div>` : ''}
    </div>

    <h2 class="sec">Sonidos</h2>
    <div class="kicker grp">Música que respira</div>
    <p class="note">Una capa musical que sigue tus respiraciones: sube al coger aire y baja al soltarlo.</p>
    <div class="seg big">${mus}</div>
    ${d.music ? rangeRow('Volumen', 'musicVol', 0, 100, 1, 'pct') : ''}
    <div class="kicker grp">Fondo al respirar</div>
    ${bedHTML('bed', d.bed)}
    <div class="kicker grp">Fondo en la apnea</div>
    ${bedHTML('apneaBed', d.apneaBed)}
    ${rangeRow('Transición', 'trans', 1, 30, 1, 's')}<div class="sub">Fundido entre el fondo de respiración y el de apnea</div>

    <div class="kicker grp">Coger y soltar aire</div>
    <div class="row"><label>Sonido</label><span class="grow muted">Tus grabaciones en cada respiración</span>${switchHTML('breathClips', d.breathClips)}</div>
    ${d.breathClips ? `${rangeRow('Volumen', 'vols.breath', 0, 100, 1, 'pct')}${rangeRow('Reverb', 'tail', 0, 100, 5, 'tail')}<div class="sub">Recorta la cola de reverb si a ritmo rápido se amontona</div>` : ''}

    <div class="kicker grp">Voces</div>
    <div class="row"><label>Cuenta atrás</label><span class="grow muted">«10 más · 5 · 3 · 1»</span>${switchHTML('countdown', d.countdown)}</div>
    <div class="row"><label>Rondas</label><span class="grow muted">«Ronda número 2, 3», luego campana</span>${switchHTML('voices', d.voices)}</div>
    ${rangeRow('Volumen', 'vols.voice', 0, 100, 1, 'pct')}

    <div class="kicker grp">Gongs</div>
    ${gongRow('apnea', 'Empieza la apnea', 'Al terminar las respiraciones')}
    ${gongRow('air', 'Coge aire', 'Al terminar la apnea')}

    <div class="kicker grp">Aguantar con aire</div>
    <div class="row"><label>Duración</label>${stepper('recovery', d.recovery, 5, 5, 60, `${d.recovery} s`)}</div>
    <div class="row"><label>Al soltar</label><span class="grow muted">Sonido de soltar aire</span>${switchHTML('releaseClip', d.releaseClip)}</div>

    <h2 class="sec">Ajustes</h2>
    ${rangeRow('Preparación', 'prep', 0, 60, 1, 's')}<div class="sub">Tiempo para ponerte cómodo antes de empezar</div>
    ${rangeRow('Volumen', 'master', 10, 100, 1, 'pct')}
    <div style="height:22px"></div>
    <button class="btn gold wide" data-act="ed-play">Empezar ahora</button>`;
}

// ---------- Ritmo: bolita que respira ----------
let tempoRAF = null;
function startTempoAnim() {
  if (tempoRAF) return;
  const t0 = performance.now();
  const frame = () => {
    tempoRAF = requestAnimationFrame(frame);
    const orb = $('#tempo-orb'), d = state.draft;
    if (!orb || !d) return;
    const pv = E.breathPv && E.breathPv.t0 ? E.breathPv : null;
    const cyc = d.inhale + d.exhale;
    let t = pv ? E.ctx.currentTime - pv.t0 : (performance.now() - t0) / 1000;
    if (t < 0) t = 0;
    const w = t % cyc, inh = w < d.inhale;
    const sc = inh ? 0.55 + 0.45 * ease(w / d.inhale) : 1 - 0.45 * ease((w - d.inhale) / d.exhale);
    orb.style.transform = `scale(${sc})`;
    const l = $('#tempo-lbl'), txt = inh ? 'Coge aire' : 'Suelta';
    if (l.textContent !== txt) l.textContent = txt;
    if (pv && E.ctx.currentTime > pv.t1) { E.breathStop(); updateTryBtn(); }
  };
  frame();
}
function stopTempoAnim() { if (tempoRAF) cancelAnimationFrame(tempoRAF); tempoRAF = null; }
function updateTryBtn() {
  const b = $('#tempo-try'); if (!b) return;
  b.classList.toggle('on', !!E.breathPv); b.textContent = E.breathPv ? 'Parar' : 'Escuchar el ritmo';
}
let tryT;
function retryTempo() {
  if (!E.breathPv) return;
  clearTimeout(tryT);
  tryT = setTimeout(() => E.breathTry(state.draft).catch(() => { }), 350);
}

// ---------- Selector de sonidos ----------
const FILTERS = [['all', 'Todo'], ['nature', 'Naturaleza'], ['tone', 'Tonos'], ['music', 'Música'], ['user', 'Míos']];
function openPicker(path) {
  state.pick = path;
  const cur = getPath(state.draft, path) || {};
  const f = state.filter;
  const item = s => `<div class="pick ${cur.sound === s.id ? 'cur' : ''}"><span class="sw" style="background:${s.art}"></span>
    <button class="pn" style="text-align:left" data-act="pick" data-id="${s.id}"><b>${esc(s.name)}</b><small>${esc(s.desc || s.group || '')}</small></button>
    <button class="icon-btn sm" data-act="audition" data-id="${s.id}" aria-label="Escuchar">${state.auditions.has(s.id) ? I.pause : I.play}</button></div>`;
  const ua = userAmbients();
  const grp = (k, title, list) => (f === 'all' || f === k) && list.length ? `<div class="kicker grp">${title}</div>${list.map(item).join('')}` : '';
  openSheet(`<div class="sheet-h"><h3>Elegir sonido</h3><button class="icon-btn" data-act="sheet-close">${I.close}</button></div>
    <div class="chips">${FILTERS.map(([k, n]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="filter" data-f="${k}">${n}</button>`).join('')}</div>
    <div class="pick ${!cur.sound ? 'cur' : ''}"><span class="sw none"></span><button class="pn" style="text-align:left" data-act="pick" data-id=""><b>Silencio</b><small>Sin fondo</small></button></div>
    ${grp('nature', 'Naturaleza', NATURE)}${grp('tone', 'Tonos', TONES)}${grp('music', 'Música', MUSIC)}
    ${grp('user', 'Mis sonidos', ua)}${f === 'user' && !ua.length ? '<p class="empty-mix">Aún no tienes sonidos propios. Impórtalos en la pestaña Sonidos.</p>' : ''}`);
}

function openSheet(html) {
  const s = $('#sheet');
  const keepScroll = !s.hidden && s.firstElementChild ? s.firstElementChild.scrollTop : 0;
  s.innerHTML = `<div class="sheet-in">${html}</div>`;
  s.hidden = false;
  s.firstElementChild.scrollTop = keepScroll;
  paintRanges(s);
}

function closeSheet() {
  const s = $('#sheet');
  s.hidden = true; s.innerHTML = '';
  if (rec && rec.mr && rec.mr.state === 'recording') rec.mr.stop();
  rec = null;
  state.auditions.forEach(id => E.previewStop(id));
  state.auditions.clear();
  state.pick = null;
}

// ---------- Biblioteca ----------
function viewLib() {
  const tile = s => {
    const on = E.isPreviewing(s.id), v = state.libVol[s.id] ?? 60;
    return `<div class="tile-wrap"><button class="tile ${on ? 'on' : ''}" data-act="lib-toggle" data-id="${s.id}" style="--art:${s.art}">
      <span class="art"></span><span class="eq"><i></i><i></i><i></i></span><span class="tn">${esc(s.name)}</span>${s.desc ? `<span class="td">${esc(s.desc)}</span>` : ''}</button>
      ${on ? `<input type="range" min="0" max="100" value="${v}" data-libvol="${s.id}" aria-label="Volumen">` : ''}</div>`;
  };
  const urow = u => `<div class="urow"><span class="sw" style="background:${u.kind === 'gong' ? USER_GONG_COLOR : USER_ART}"></span>
    <div class="grow"><input class="name" value="${esc(u.name)}" data-urename="${u.id}"><small>${fmt(u.duration)} · ${u.kind === 'gong' ? 'gong' : 'fondo en bucle'}</small></div>
    <div class="seg"><button class="${u.kind === 'ambient' ? 'on' : ''}" data-act="u-kind" data-id="${u.id}" data-k="ambient">Fondo</button><button class="${u.kind === 'gong' ? 'on' : ''}" data-act="u-kind" data-id="${u.id}" data-k="gong">Gong</button></div>
    <button class="icon-btn sm" data-act="u-play" data-id="${u.id}">${E.isPreviewing(u.id) ? I.pause : I.play}</button>
    <button class="icon-btn sm" data-act="u-del" data-id="${u.id}" aria-label="Borrar">${I.close}</button></div>`;
  const shotRow = (id, name, color) => `<div class="urow"><span class="gdot" style="--gc:${color};margin:0 10px"></span><div class="grow"><b style="font-weight:600">${esc(name)}</b></div><button class="icon-btn sm" data-act="lib-shot" data-id="${id}">${I.play}</button></div>`;
  const any = E.previews.size > 0;
  return `<div class="page-h"><h1>Sonidos</h1><p>Toca para escuchar. Puedes mezclar varios a la vez.</p></div>
    <h2 class="sec">Tu Wim Hof</h2>
    ${shotRow('inhale', WH.inhale.name, C_BREATH)}${shotRow('exhale', WH.exhale.name, C_BREATH)}
    ${shotRow('wh-apnea', WH['wh-apnea'].name, '#cf5139')}${shotRow('wh-aire', WH['wh-aire'].name, '#d4ae72')}
    ${['v10', 'v5', 'v3', 'v1', 'ronda2', 'ronda3'].map(id => shotRow(id, 'Voz ' + WH[id].name, '#bf93a6')).join('')}
    <div class="kicker grp" style="margin-top:30px">Naturaleza · grabaciones reales</div><div class="grid">${NATURE.map(tile).join('')}</div>
    <div class="kicker grp" style="margin-top:22px">Tonos de meditación</div><div class="grid">${TONES.map(tile).join('')}</div>
    <div class="kicker grp" style="margin-top:22px">Música grabada</div><div class="grid">${MUSIC.map(tile).join('')}</div>
    <h2 class="sec">Campanas</h2>
    ${GONGS.filter(g => !WH[g.id]).map(g => shotRow(g.id, g.name, g.color)).join('')}
    <h2 class="sec">Mis sonidos</h2>
    ${state.user.map(urow).join('') || '<p class="empty-mix">Graba o importa tus audios: la música de fondo que usabas, otro gong, tu voz…</p>'}
    <div class="ph-actions" style="margin-top:12px"><button class="btn" data-act="rec-open">${I.mic.replace('<svg', '<svg width="18" height="18"')} Grabar</button><button class="btn" data-act="imp">${I.file.replace('<svg', '<svg width="18" height="18"')} Importar</button></div>
    <div class="credits">Grabaciones de naturaleza y música en dominio público (CC0) de Freesound:
      ${[...NATURE, ...MUSIC].map(s => `<a href="https://freesound.org/s/${s.fs}/" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(' · ')}.
      Tonos y campanas sintetizados en el propio móvil.</div>
    ${any ? `<button class="btn gold stop-all" data-act="lib-stop">${I.pause.replace('<svg', '<svg width="16" height="16"')} Parar todo</button>` : ''}`;
}

// ---------- Grabación e importación ----------
let rec = null;
function openRecorder() {
  openSheet(`<div class="sheet-h"><h3>Grabar sonido</h3><button class="icon-btn" data-act="sheet-close">${I.close}</button></div>
    <div class="rec" id="rec"><div class="rec-time" id="rec-t">0:00</div><div class="rec-meter"><i id="rec-m"></i></div>
    <button class="rec-btn" data-act="rec-toggle" aria-label="Grabar"><i></i></button>
    <p class="muted" id="rec-msg">Toca para grabar. Un cuenco real, tu voz, un gong…</p></div>`);
}

async function recToggle(btn) {
  if (rec && rec.mr && rec.mr.state === 'recording') { rec.mr.stop(); return; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch { toast('No se pudo acceder al micrófono'); return; }
  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 192000 } : undefined);
  const chunks = [];
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  const ctx = E.unlock();
  const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
  an.fftSize = 1024; src.connect(an);
  const data = new Float32Array(an.fftSize), t0 = Date.now();
  const r = rec = { mr };
  r.timer = setInterval(() => {
    an.getFloatTimeDomainData(data);
    let pk = 0; for (const v of data) pk = Math.max(pk, Math.abs(v));
    const m = $('#rec-m'), t = $('#rec-t');
    if (m) m.style.width = Math.min(100, pk * 140) + '%';
    if (t) t.textContent = fmt((Date.now() - t0) / 1000);
  }, 80);
  mr.onstop = () => {
    clearInterval(r.timer);
    stream.getTracks().forEach(t => t.stop());
    src.disconnect();
    if (rec !== r) return;
    const blob = new Blob(chunks, { type: mr.mimeType || mime || 'audio/mp4' });
    showRecSave(blob, (Date.now() - t0) / 1000);
  };
  mr.start(250);
  btn.classList.add('on');
  $('#rec-msg').textContent = 'Grabando… toca para parar';
}

function showRecSave(blob, dur) {
  rec.blob = blob; rec.dur = dur; rec.kind = dur < 25 ? 'gong' : 'ambient';
  const url = URL.createObjectURL(blob);
  $('#rec').innerHTML = `<audio controls src="${url}" style="width:100%"></audio>
    <div class="field"><span class="kicker">Nombre</span><input type="text" id="rec-name" value="Mi grabación ${state.user.length + 1}"></div>
    <div class="field"><span class="kicker">Usar como</span><div class="seg"><button class="${rec.kind === 'ambient' ? 'on' : ''}" data-act="rec-kind" data-k="ambient">Fondo en bucle</button><button class="${rec.kind === 'gong' ? 'on' : ''}" data-act="rec-kind" data-k="gong">Gong / campana</button></div></div>
    <div style="display:flex;gap:10px;margin-top:8px"><button class="btn" data-act="sheet-close">Descartar</button><button class="btn gold" style="flex:1" data-act="rec-save">Guardar</button></div>`;
}

async function saveUserSound(blob, name, kind, duration) {
  await userSounds.put({ id: uid('u_'), name, kind, duration, created: Date.now(), blob, type: blob.type });
  await loadUser();
}

function mediaDuration(file) {
  return new Promise(res => {
    const a = new Audio(), url = URL.createObjectURL(file);
    const done = d => { URL.revokeObjectURL(url); res(isFinite(d) ? d : 60); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(60);
    a.src = url;
  });
}

async function importFiles(files) {
  for (const f of files) {
    const d = await mediaDuration(f);
    await saveUserSound(f, f.name.replace(/\.[^.]+$/, ''), d < 30 ? 'gong' : 'ambient', d);
  }
  toast(files.length > 1 ? `${files.length} sonidos importados` : 'Sonido importado');
  render();
}

// ---------- Diario ----------
const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; };
function stats() {
  const per = {};
  state.history.forEach(h => { const k = dayKey(h.date); per[k] = (per[k] || 0) + h.done / 60; });
  let streak = 0;
  const d = new Date();
  if (!per[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (per[dayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
  // La mejor apnea libre (si aún no hay ninguna, la más larga de las cronometradas)
  const bestOpen = state.history.reduce((a, h) => Math.max(a, h.open || 0), 0);
  const best = bestOpen || state.history.reduce((a, h) => Math.max(a, ...(h.apneas || [])), 0);
  return { streak, best, bestOpen, count: state.history.length, per };
}

function viewDiary() {
  const st = stats();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - 34);
  const cells = [];
  for (let i = 0; i < 35; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const m = st.per[dayKey(d)] || 0;
    cells.push(`<i class="${m >= 15 ? 'l3' : m >= 8 ? 'l2' : m > 0 ? 'l1' : ''} ${i === 34 ? 'today' : ''}" title="${d.toLocaleDateString('es')}"></i>`);
  }
  const MOOD = ['', '😣', '😐', '🙂', '😌', '✨'];
  const rows = state.history.slice().reverse().slice(0, 60).map(h => {
    const d = new Date(h.date);
    const ap = (h.apneas || []).map(fmt);
    if (h.open != null) ap.push(`<b class="openb">${fmt(h.open)}</b>`);
    return `<div class="hrow"><div class="d"><b>${d.getDate()}</b><span>${d.toLocaleDateString('es', { month: 'short' }).replace('.', '')}</span></div>
      <div class="grow"><b style="font-weight:600">${esc(h.name)}</b><div class="muted" style="font-size:13px">${ap.length ? `Apneas ${ap.join(' · ')}` : 'Sin apneas'}${h.completed ? '' : ' · incompleta'} · ${d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</div></div>
      <span class="mood">${MOOD[h.mood || 0]}</span></div>`;
  }).join('');
  return `<div class="page-h"><h1>Diario</h1><p>Tus respiraciones, día a día.</p></div>
    <div class="stats"><div class="stat"><b>${st.streak}</b><span>racha (días)</span></div><div class="stat"><b>${st.best ? fmt(st.best) : '–'}</b><span>${st.bestOpen ? 'mejor apnea libre' : 'mejor apnea'}</span></div><div class="stat"><b>${st.count}</b><span>sesiones</span></div></div>
    <div class="heat">${cells.join('')}</div>
    <h2 class="sec">Sesiones</h2>
    ${rows || '<p class="empty-mix">Aquí aparecerán tus sesiones y tus tiempos de apnea.</p>'}
    <h2 class="sec">Copia de seguridad</h2>
    <p class="muted" style="font-size:13.5px;margin-top:-4px">Tus sesiones y tu diario viven en este móvil. Exporta una copia de vez en cuando.</p>
    <div class="ph-actions"><button class="btn sm" data-act="export">Exportar</button><button class="btn sm" data-act="import-json">Importar copia</button></div>
    <div class="credits">WIM HOFZ v${VERSION} · hecha a medida 🙏</div>`;
}

async function exportBackup() {
  const data = JSON.stringify({ app: 'wimhofz', v: 1, sessions: state.sessions, history: state.history }, null, 1);
  const file = new File([data], `wimhofz-copia-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Copia WIM HOFZ' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
}

async function importBackup(file) {
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'wimhofz' || !Array.isArray(j.sessions)) throw 0;
    const ids = new Set(state.sessions.map(s => s.id));
    j.sessions.forEach(s => { if (!ids.has(s.id)) state.sessions.push(s); });
    const hs = new Set(state.history.map(h => h.date));
    (j.history || []).forEach(h => { if (!hs.has(h.date)) state.history.push(h); });
    state.history.sort((a, b) => a.date.localeCompare(b.date));
    saveSessions(); saveHistory(); render(); toast('Copia importada');
  } catch { toast('Ese archivo no es una copia válida'); }
}

// ---------- Reproductor ----------
let PL = null;
const RING_C = 2 * Math.PI * 140;
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

async function startSession(s) {
  E.previewStopAll(); E.breathStop(true); stopTempoAnim();
  E.unlock();
  const n = s.rounds.length;
  const el = $('#player');
  el.className = '';
  el.innerHTML = `<div class="pl-bg"></div>
    <div class="pl">
      <div class="pl-top"><button class="icon-btn" data-act="pl-stop" aria-label="Terminar">${I.close}</button><span class="nm" id="pl-nm">${esc(s.name)}</span><button class="icon-btn" data-act="pl-black" aria-label="Pantalla negra">${I.moon}</button></div>
      <div class="pl-mid">
        <div class="ring"><div class="orb big" id="pl-orb"></div>
          <svg viewBox="0 0 300 300"><circle class="trk" cx="150" cy="150" r="140"/><circle class="prg" id="pl-prg" cx="150" cy="150" r="140" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/></svg>
          <div class="ring-c"><div class="pl-time" id="pl-big"></div><div class="pl-sub" id="pl-sub"></div></div>
        </div>
        <div class="pl-phase" id="pl-lbl"></div>
        <div class="pl-dots">${s.rounds.map((_, i) => `<i data-rd="${i}"></i>`).join('')}</div>
        <div class="pl-next" id="pl-next"></div>
      </div>
      <div class="pl-bottom"><button class="pl-btn" data-act="pl-pause" id="pl-pp" aria-label="Pausa">${I.pause}</button></div>
      <p class="pl-tip" id="pl-tip">Puedes bloquear el móvil y el sonido sigue. La luna pone la pantalla en negro.</p>
    </div>
    <div class="pl-layer" id="pl-load"><p class="kicker">Un momento</p><h2 id="pl-load-t">Preparando…</h2><button class="pl-cancel" data-act="pl-cancel">Cancelar</button></div>
    <div class="pl-layer" id="pl-prep" hidden><p class="kicker">Túmbate o siéntate cómodo</p><div class="prep-n" id="pl-prep-n"></div><p>${n} ${n === 1 ? 'ronda' : 'rondas'} · empieza cogiendo aire</p><button class="pl-cancel" data-act="pl-cancel">Cancelar</button></div>
    <div class="pl-layer" id="pl-confirm" hidden><h2>¿Terminar ya?</h2><p id="pl-confirm-t"></p><div class="btns"><button class="btn" data-act="pl-no">Seguir</button><button class="btn gold" data-act="pl-yes">Terminar</button></div></div>
    <div class="pl-layer" id="pl-int" hidden><h2>En pausa</h2><p>El sistema ha parado el sonido (una llamada, otra app…).</p><div class="btns"><button class="btn gold" data-act="pl-resume">Continuar</button></div></div>
    <div class="pl-layer soft" id="pl-done" hidden></div>
    <div class="black" id="pl-black" hidden><p id="pl-black-t">Toca dos veces para volver</p></div>`;
  el.hidden = false;
  PL = { s, done: false, lastTap: 0, wake: null, intSince: 0, histIdx: -1, held: null, key: '' };
  try {
    await E.start(s, p => { const t = $('#pl-load-t'); if (t) t.textContent = `Preparando… ${Math.round(p * 100)}%`; });
  } catch (err) {
    console.error(err); toast('No se pudieron cargar los sonidos'); closePlayer(); return;
  }
  if (!PL) { E.stop(true); return; }
  PL.P = E.session.P;
  $('#pl-load').hidden = true;
  setupMediaSession(s);
  keepAwake();
  const loop = () => { if (!PL) return; PL.raf = requestAnimationFrame(loop); tickPlayer(); };
  loop();
  // por si la pantalla se apaga: el rAF se duerme, esto no
  PL.timer = setInterval(() => { if (document.hidden) tickPlayer(); }, 1000);
}

function setupMediaSession(s) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: 'WIM HOFZ', album: 'Respiración', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    navigator.mediaSession.setActionHandler('pause', () => setPaused(true));
    navigator.mediaSession.setActionHandler('play', () => setPaused(false));
    navigator.mediaSession.playbackState = 'playing';
  } catch { }
}

async function setPaused(p) {
  if (!PL || PL.done || PL.held != null) return;
  if (p) { await E.pause(); E.holdAudio(false); } else { await E.resume(); }
  const b = $('#pl-pp'); if (b) b.innerHTML = p ? I.play : I.pause;
  $('#player').classList.toggle('paused', p);
  try { navigator.mediaSession.playbackState = p ? 'paused' : 'playing'; } catch { }
}

const LABEL = { in: 'Coge aire', out: 'Suelta', apnea: 'Sin respirar', hold: 'Coge aire y aguanta', release: 'Suelta el aire', open: 'Déjate llevar' };

function setText(id, v) { const e = $('#' + id); if (e && e.innerHTML !== v) e.innerHTML = v; }

function tickPlayer() {
  if (!PL || !PL.P) return;
  const st = E.status();
  if (!st) return;
  const { s, P } = PL;
  const root = $('#player');
  const prep = $('#pl-prep');
  if (st.state === 'prep') { prep.hidden = false; $('#pl-prep-n').textContent = Math.ceil(st.prepLeft); }
  else if (!prep.hidden) prep.hidden = true;

  // Pausa provocada por el sistema (llamadas, otra app…)
  const int = $('#pl-int');
  if (!st.paused && st.ctxState !== 'running' && st.state !== 'done') {
    PL.intSince = PL.intSince || Date.now();
    if (Date.now() - PL.intSince > 1500) int.hidden = false;
  } else { PL.intSince = 0; if (!int.hidden) int.hidden = true; }

  if (st.state === 'ending' || st.state === 'done' || st.state === 'tail') {
    if (!PL.done) {
      if (PL.held == null && P.open && st.state === 'done') PL.held = (s.openMax || 20) * 60;
      finish();
    }
    if (st.state === 'done' && !PL.stopped) { PL.stopped = true; E.stop(); }
    return;
  }
  if (st.state !== 'run') return;

  const g = st.seg, orb = $('#pl-orb');
  let kind = g.kind, big = '', sub = '', next = '', prog = 0, scale = 0.6;
  if (g.kind === 'breath') {
    kind = st.phase;
    big = String(st.k); sub = `de ${g.N}`;
    const left = g.N - st.k;
    next = left ? `Faltan ${left} ${left === 1 ? 'respiración' : 'respiraciones'}` : 'Última respiración';
    prog = (st.k - 1 + (st.phase === 'out' ? 0.5 + st.p / 2 : st.p / 2)) / g.N;
    scale = st.phase === 'in' ? 0.6 + 0.4 * ease(st.p) : 1 - 0.4 * ease(st.p);
  } else if (g.kind === 'apnea' && g.open) {
    kind = 'open';
    big = fmt(st.inSeg); sub = 'toca la pantalla<br>cuando cojas aire';
    next = '';
    prog = 1;
    scale = 0.62 + 0.04 * Math.sin(st.elapsed * 0.6);
    root.classList.toggle('dim', st.inSeg > 10);
  } else if (g.kind === 'apnea') {
    big = fmt(g.end - g.start - st.inSeg); sub = 'sin respirar';
    next = 'Luego, coge aire';
    prog = st.inSeg / g.dur;
    scale = 0.6 + 0.02 * Math.sin(st.elapsed * 0.8);
  } else if (g.kind === 'hold') {
    big = String(Math.ceil(g.end - g.start - st.inSeg)); sub = 'segundos';
    next = 'Aguanta con los pulmones llenos';
    prog = st.inSeg / (g.end - g.start);
    scale = Math.min(1, 0.6 + 0.4 * ease(st.inSeg / 2));
  } else if (g.kind === 'release') {
    big = '·'; sub = '';
    next = g.round + 1 < s.rounds.length ? `Ronda ${g.round + 2}` : 'Fin';
    prog = st.inSeg / (g.end - g.start);
    scale = 1 - 0.4 * ease(st.inSeg / 2);
  } else if (g.kind === 'intro') {
    kind = 'intro';
    big = String(g.round + 1); sub = 'ronda';
    next = `${roundCfg(s, g.round).breaths} respiraciones`;
    prog = st.inSeg / (g.end - g.start);
    scale = 0.6;
  }
  orb.style.transform = `scale(${scale})`;
  $('#pl-prg').style.strokeDashoffset = RING_C * (1 - clamp(prog, 0, 1));
  setText('pl-big', big); setText('pl-sub', sub); setText('pl-next', next);
  setText('pl-lbl', kind === 'intro' ? `Ronda ${g.round + 1}` : LABEL[kind]);
  const key = `${g.round}:${g.kind}`;
  if (PL.key !== key) {
    PL.key = key;
    const col = g.kind === 'breath' || g.kind === 'intro' ? C_BREATH : g.kind === 'hold' || g.kind === 'release' ? C_HOLD : g.open ? C_OPEN : C_APNEA;
    root.style.setProperty('--pcol', col);
    root.style.setProperty('--glow', hexA(col, 0.24));
    root.style.setProperty('--glow2', hexA(col, 0.3));
    root.classList.toggle('open-ap', !!g.open);
    setText('pl-nm', `Ronda ${g.round + 1} de ${s.rounds.length}`);
    document.querySelectorAll('.pl-dots i').forEach(d => {
      const r = +d.dataset.rd;
      d.className = r < g.round ? 'done' : r === g.round ? 'cur' : '';
    });
    if (g.open) {
      $('#pl-tip').textContent = 'Toca en cualquier sitio cuando cojas aire. Se guardará tu tiempo.';
      $('#pl-black-t').textContent = 'Toca cuando cojas aire';
    }
  }
}

// Toque durante la apnea libre: guarda el tiempo y apaga todo despacio
function releaseOpen() {
  if (!PL || PL.held != null) return false;
  const st = E.status();
  if (!st || st.state !== 'run' || !st.seg.open) return false;
  PL.held = E.release(PL.s.endFade ?? 15);
  $('#player').classList.remove('dim');
  $('#pl-black').hidden = true;
  setText('pl-big', fmt(PL.held)); setText('pl-sub', 'tu apnea'); setText('pl-lbl', 'Vuelve poco a poco');
  return true;
}

function record(completed, upTo) {
  const { s, P } = PL;
  const apneas = P.segs.filter(g => g.kind === 'apnea' && !g.open && (upTo == null || g.end <= upTo)).map(g => g.dur);
  const elapsed = Math.max(0, upTo ?? (P.D + (PL.held || 0)));
  state.history.push({ date: new Date().toISOString(), name: s.name, apneas, open: PL.held != null ? Math.round(PL.held) : null, done: Math.round(elapsed), completed });
  PL.histIdx = state.history.length - 1;
  saveHistory();
}

function finish() {
  PL.done = true;
  record(true);
  const h = state.history[PL.histIdx];
  const list = h.apneas.map((a, i) => `<span><small>Ronda ${i + 1}</small>${fmt(a)}</span>`).join('')
    + (h.open != null ? `<span class="openb"><small>Ronda ${h.apneas.length + 1} · libre</small>${fmt(h.open)}</span>` : '');
  const L = $('#pl-done');
  L.innerHTML = `<p class="kicker">Sesión completada</p>
    ${h.open != null ? `<h2>${fmt(h.open)}</h2><p>Tu apnea final</p>` : `<h2>${PL.s.rounds.length} ${PL.s.rounds.length === 1 ? 'ronda' : 'rondas'}</h2>`}
    <div class="ap-list">${list}</div>
    <p>¿Cómo te sientes?</p>
    <div class="moods">${['😣', '😐', '🙂', '😌', '✨'].map((m, i) => `<button data-act="mood" data-m="${i + 1}">${m}</button>`).join('')}</div>
    <div class="btns"><button class="btn gold" data-act="pl-close">Cerrar</button></div>`;
  // tras la apnea libre, la pantalla espera un poco a que vuelvas
  setTimeout(() => { if (L.isConnected) L.hidden = false; }, h.open != null ? 4000 : 600);
  $('#pl-black').hidden = true;
  releaseWake();
}

async function keepAwake() {
  try { if (PL && !PL.wake && 'wakeLock' in navigator) PL.wake = await navigator.wakeLock.request('screen'); } catch { }
}
function enterBlack() { $('#pl-black').hidden = false; keepAwake(); }
function releaseWake() { if (PL && PL.wake) { PL.wake.release().catch(() => { }); PL.wake = null; } }

function closePlayer() {
  if (PL) { clearInterval(PL.timer); cancelAnimationFrame(PL.raf); releaseWake(); }
  PL = null;
  const el = $('#player'); el.hidden = true; el.innerHTML = ''; el.className = '';
  try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch { }
  render();
}

// ---------- Eventos ----------
function armDelete(btn, fn) {
  if (btn.dataset.armed) { fn(); return; }
  btn.dataset.armed = '1';
  const old = btn.innerHTML; btn.textContent = '¿Seguro?';
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.innerHTML = old; } }, 3000);
}

const findSession = id => state.sessions.find(s => s.id === id);

function saveDraft() {
  const d = state.draft;
  const i = state.sessions.findIndex(s => s.id === d.id);
  if (i >= 0) state.sessions[i] = clone(d); else state.sessions.unshift(clone(d));
  saveSessions();
  state.editingId = d.id;
  state.draftOrig = JSON.stringify(d);
}

function openEditor(s, isNew) {
  state.draft = s; state.draftOrig = JSON.stringify(s); state.editingId = isNew ? null : s.id;
  state.open.clear(); state.tab = 'edit'; render(); window.scrollTo(0, 0);
}

document.addEventListener('click', async e => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) return go(tabBtn.dataset.tab);
  if (e.target.id === 'sheet') return closeSheet();
  if (PL && e.target.closest('#pl-black')) {
    if (releaseOpen()) return;
    const now = Date.now();
    if (now - PL.lastTap < 450) $('#pl-black').hidden = true;
    PL.lastTap = now;
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el) {
    if (PL && e.target.closest('#player') && !e.target.closest('.pl-layer:not([hidden])')) releaseOpen();
    return;
  }
  const a = el.dataset.act, d = state.draft;
  const id = el.dataset.id, i = el.dataset.i != null ? +el.dataset.i : null;

  switch (a) {
    // Inicio
    case 'new': openEditor(base(), true); break;
    case 'more': openMore(id); break;
    case 'edit': closeSheet(); openEditor(clone(findSession(id))); break;
    case 'dup': {
      closeSheet();
      const s = clone(findSession(id)); s.id = uid('s_'); s.name += ' (copia)';
      state.sessions.splice(state.sessions.findIndex(x => x.id === id) + 1, 0, s); saveSessions(); render(); toast('Duplicada'); break;
    }
    case 'del': armDelete(el, () => { closeSheet(); state.sessions = state.sessions.filter(s => s.id !== id); saveSessions(); render(); toast('Sesión borrada'); }); break;
    case 'play': startSession(clone(findSession(id))); break;

    // Editor
    case 'ed-back':
      if (JSON.stringify(d) !== state.draftOrig) { armDelete(el, () => go('home')); el.textContent = '¿Descartar?'; }
      else go('home');
      break;
    case 'ed-save': saveDraft(); toast('Sesión guardada'); go('home'); break;
    case 'ed-play': saveDraft(); startSession(clone(state.draft)); break;
    case 'step': {
      const p = el.dataset.path, obj = p.startsWith('prog.') ? state : d;
      const v = clamp((+getPath(obj, p) || 0) + +el.dataset.d, +el.dataset.min, +el.dataset.max);
      setPath(obj, p, v);
      if (p === 'breaths' || /\.breaths$/.test(p)) retryTempo();
      render(); break;
    }
    case 'tempo': d.inhale = +el.dataset.a; d.exhale = +el.dataset.b; render(); retryTempo(); break;
    case 'tempo-try':
      if (E.breathPv) E.breathStop();
      else E.breathTry(d).catch(() => toast('No se pudieron cargar los sonidos'));
      updateTryBtn(); break;
    case 'music': d.music = el.dataset.m || null; render(); retryTempo(); break;
    case 'r-add': {
      const last = d.rounds[d.rounds.length - 1];
      const r = { ...clone(last), id: uid('r_'), apnea: clamp(last.apnea + state.prog.step, 10, 600) };
      d.rounds.push(r); render(); break;
    }
    case 'r-dup': d.rounds.splice(i + 1, 0, { ...clone(d.rounds[i]), id: uid('r_') }); render(); toast(`Ronda ${i + 1} duplicada`); break;
    case 'r-del': d.rounds.splice(i, 1); render(); break;
    case 'r-open': state.open.has(id) ? state.open.delete(id) : state.open.add(id); render(); break;
    case 'ov-on': {
      const k = el.dataset.k, r = d.rounds[i];
      r[k] = k === 'breaths' ? d.breaths : clone(d[k]);
      render(); break;
    }
    case 'ov-off': delete d.rounds[i][el.dataset.k]; render(); break;
    case 'prog-go':
      d.rounds.forEach((r, k) => { r.apnea = clamp(state.prog.from + k * state.prog.step, 10, 600); });
      render(); toast('Apneas escalonadas'); break;
    case 'bed-pick': openPicker(el.dataset.path); break;
    case 'filter': state.filter = el.dataset.f; openPicker(state.pick); break;
    case 'pick': {
      const cur = getPath(d, state.pick) || {};
      setPath(d, state.pick, { sound: id || null, vol: cur.vol || 45 });
      closeSheet(); render(); break;
    }
    case 'audition':
      if (state.auditions.has(id)) { state.auditions.delete(id); E.previewStop(id); el.innerHTML = I.play; }
      else { state.auditions.add(id); el.innerHTML = I.pause; E.previewSet(id, 60).catch(() => toast('No se pudo cargar')); }
      break;
    case 'g-test': { const g = getPath(d, el.dataset.path); E.playShot(g.type, g.vol).catch(() => toast('No se pudo cargar el gong')); break; }
    case 'sheet-close': closeSheet(); break;

    // Biblioteca
    case 'lib-toggle':
      if (E.isPreviewing(id)) E.previewStop(id);
      else E.previewSet(id, state.libVol[id] ?? 60).catch(() => { toast('No se pudo cargar'); render(); });
      render(); break;
    case 'lib-stop': E.previewStopAll(); render(); break;
    case 'lib-shot': E.playShot(id, 80).catch(() => toast('No se pudo cargar')); break;
    case 'u-kind': {
      const u = await userSounds.get(id); u.kind = el.dataset.k; await userSounds.put(u); E.forgetUser(id); await loadUser(); render(); break;
    }
    case 'u-play': {
      const u = state.user.find(x => x.id === id);
      if (u.kind === 'gong') E.playShot(id, 80).catch(() => toast('No se pudo reproducir'));
      else { if (E.isPreviewing(id)) E.previewStop(id); else E.previewSet(id, 70).catch(() => toast('No se pudo reproducir')); render(); }
      break;
    }
    case 'u-del': armDelete(el, async () => { E.previewStop(id); await userSounds.del(id); E.forgetUser(id); await loadUser(); render(); }); break;
    case 'rec-open': openRecorder(); break;
    case 'rec-toggle': recToggle(el); break;
    case 'rec-kind': rec.kind = el.dataset.k; el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); break;
    case 'rec-save': {
      const name = ($('#rec-name').value || 'Mi grabación').trim();
      await saveUserSound(rec.blob, name, rec.kind, rec.dur);
      closeSheet(); render(); toast('Guardado en Mis sonidos'); break;
    }
    case 'imp': $('#file-in').click(); break;

    // Diario
    case 'export': exportBackup(); break;
    case 'import-json': $('#json-in').click(); break;

    // Reproductor
    case 'pl-pause': setPaused(!E.session?.paused); break;
    case 'pl-stop': {
      if (!PL) return;
      if (PL.done) { E.stop(); closePlayer(); break; }
      const st = E.status();
      $('#pl-confirm-t').textContent = st && st.elapsed > 0 ? `Llevas ${fmt(st.elapsed)}.` : '';
      $('#pl-confirm').hidden = false; break;
    }
    case 'pl-no': $('#pl-confirm').hidden = true; break;
    case 'pl-cancel': E.stop(true); closePlayer(); break;
    case 'pl-yes': {
      const st = E.status();
      if (st && st.elapsed >= 60 && PL.P) record(false, st.elapsed);
      E.stop(); closePlayer(); break;
    }
    case 'pl-resume': await E.resume(); $('#pl-int').hidden = true; break;
    case 'pl-black': enterBlack(); break;
    case 'mood':
      if (PL && PL.histIdx >= 0) { state.history[PL.histIdx].mood = +el.dataset.m; saveHistory(); }
      el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el));
      break;
    case 'pl-close': E.stop(); closePlayer(); break;
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.type === 'range') paintRange(t);
  if (t.dataset.libvol) {
    const v = +t.value; state.libVol[t.dataset.libvol] = v; LS.set('libVol', state.libVol);
    E.previewSet(t.dataset.libvol, v).catch(() => { });
    return;
  }
  const b = t.dataset.bind;
  if (!b || !state.draft || t.tagName === 'SELECT') return;
  const v = t.type === 'range' ? +t.value : t.value;
  setPath(state.draft, b, v);
  const out = document.querySelector(`[data-out="${b}"]`);
  if (out) out.textContent = FMT[t.dataset.fmt](v);
  if (b === 'inhale' || b === 'exhale') {
    refreshEditorTimeline();
    document.querySelectorAll('.chips .chip[data-act=tempo]').forEach(c => c.classList.toggle('on', +c.dataset.a === state.draft.inhale && +c.dataset.b === state.draft.exhale));
  }
  if (['inhale', 'exhale', 'tail', 'vols.breath', 'musicVol'].includes(b)) retryTempo();
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'file-in') { if (t.files.length) await importFiles([...t.files]); t.value = ''; return; }
  if (t.id === 'json-in') { if (t.files[0]) await importBackup(t.files[0]); t.value = ''; return; }
  if (t.dataset.urename) {
    const u = await userSounds.get(t.dataset.urename); u.name = t.value.trim() || u.name; await userSounds.put(u); await loadUser(); return;
  }
  if (!state.draft) return;
  if (t.dataset.check) {
    setPath(state.draft, t.dataset.check, t.checked);
    if (t.dataset.check === 'breathClips') retryTempo();
    render(); return;
  }
  if (t.dataset.bind && t.tagName === 'SELECT') { setPath(state.draft, t.dataset.bind, t.value); render(); }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (E.session && !E.session.paused && E.ctx.state !== 'running') E.ctx.resume().catch(() => { });
  if (PL && !PL.done) keepAwake();
});

// ---------- Arranque ----------
(async function boot() {
  if (!LS.get('sessions', null)) saveSessions();
  await loadUser();
  render();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
})();
