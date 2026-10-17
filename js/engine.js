// Motor de audio: programa las rondas de respiración, apneas, gongs, voces y fondos.
import { makeReverbIR, makeLoop, TONE_BUILDERS, TONE_SEND, renderGong, silentWavURL, prepareTone, BREATH_MUSIC, prepareBreathMusic } from './synth.js';
import { MUSIC, WH, COUNTDOWN } from './catalog.js';
import { userSounds } from './store.js';

const LONG = 300;          // audios propios más largos que esto se reproducen en streaming
const MAX_CACHED = 7;      // bucles decodificados en memoria (iPhone agradece no pasarse)
const RELEASE_GAP = 3;     // segundos tras soltar el aire antes de la siguiente ronda

export const perceptual = v => Math.pow(Math.max(0, Math.min(1, v)), 2);

function curve(p0, p1, n = 128) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const e = 0.5 - 0.5 * Math.cos(Math.PI * (i / (n - 1)));
    a[i] = perceptual(p0 + (p1 - p0) * e);
  }
  return a;
}

// Ajustes efectivos de una ronda: lo propio de la ronda o, si no tiene, lo común.
export function roundCfg(s, i) {
  const r = s.rounds[i];
  return {
    breaths: r.breaths ?? s.breaths,
    apnea: r.apnea,
    bed: r.bed ?? s.bed,
    apneaBed: r.apneaBed ?? s.apneaBed,
    open: !!s.openEnd && i === s.rounds.length - 1,
  };
}

// Línea de tiempo de una sesión (segundos desde el comienzo, sin la preparación).
export function plan(s) {
  const segs = [], breaths = [], cues = [], periods = [];
  const inh = s.inhale, exh = s.exhale;
  let t = 0, open = false;
  s.rounds.forEach((_, i) => {
    if (open) return;
    const c = roundCfg(s, i);
    const rs = t;
    if (i > 0) {
      const vid = i === 1 ? 'ronda2' : i === 2 ? 'ronda3' : null;
      if (s.voices) { cues.push({ t, kind: 'voice', id: vid || 'bell' }); t += (vid ? WH[vid].len : 3) + 0.8; }
      else t += 2;
      segs.push({ kind: 'intro', round: i, start: rs, end: t });
    }
    const bs = t;
    for (let k = 1; k <= c.breaths; k++) {
      const left = c.breaths - k + 1;
      breaths.push({ t, type: 'in', k, N: c.breaths, dur: inh, round: i });
      breaths.push({ t: t + inh, type: 'out', k, N: c.breaths, dur: exh, round: i });
      if (s.countdown && left < c.breaths && COUNTDOWN[left]) cues.push({ t: t + 0.05, kind: 'voice', id: COUNTDOWN[left] });
      t += inh + exh;
    }
    breaths.push({ t, type: 'end', round: i });
    segs.push({ kind: 'breath', round: i, start: bs, end: t, N: c.breaths });
    periods.push({ start: rs, mix: c.bed });
    cues.push({ t, kind: 'gong', g: 'apnea' });
    if (c.open) {
      segs.push({ kind: 'apnea', round: i, start: t, end: Infinity, open: true });
      periods.push({ start: t, mix: c.apneaBed });
      open = true;
      return;
    }
    segs.push({ kind: 'apnea', round: i, start: t, end: t + c.apnea, dur: c.apnea });
    periods.push({ start: t, mix: c.apneaBed });
    t += c.apnea;
    cues.push({ t, kind: 'gong', g: 'air' });
    segs.push({ kind: 'hold', round: i, start: t, end: t + s.recovery });
    t += s.recovery;
    if (s.releaseClip) cues.push({ t, kind: 'clip', id: 'exhale' });
    segs.push({ kind: 'release', round: i, start: t, end: t + RELEASE_GAP });
    t += RELEASE_GAP;
  });
  return { segs, breaths, cues, periods, D: t, open };
}

// Quita el silencio inicial de una grabación (para que el golpe caiga a su hora).
function trimLead(ctx, buf) {
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); }
  const th = peak * 0.08, d0 = buf.getChannelData(0);
  let s = 0;
  while (s < d0.length && Math.abs(d0[s]) < th) s++;
  s = Math.max(0, s - Math.floor(buf.sampleRate * 0.02));
  if (s < buf.sampleRate * 0.05) return buf;
  const out = ctx.createBuffer(buf.numberOfChannels, buf.length - s, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(s), c);
  return out;
}

const stopAll = reg => reg.forEach(n => { try { n.stop(); } catch { } });

export class Engine {
  constructor() {
    this.ctx = null;
    this.loops = new Map();     // id -> Promise<AudioBuffer> (bucle sin cortes)
    this.shots = new Map();     // id -> Promise<AudioBuffer> (gongs, voces, respiraciones)
    this.previews = new Map();
    this.session = null;
    this.breathPv = null;
    this.userMeta = new Map();
    this.onstate = null;
  }

  setUserMeta(list) { this.userMeta = new Map(list.map(u => [u.id, u])); }

  // Llamar SIEMPRE dentro de un toque del usuario (iOS).
  unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = this.ctx = new AC({ latencyHint: 'playback' });
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -5; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.004; lim.release.value = 0.3;
      this.master = ctx.createGain();
      this.master.connect(lim).connect(ctx.destination);
      // Ganancia de compensación para ambientes y tonos (gongs, voces y respiraciones van aparte)
      this.mk = ctx.createGain(); this.mk.gain.value = 3.2; this.mk.connect(this.master);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = makeReverbIR(ctx);
      const ret = ctx.createGain(); ret.gain.value = 0.6;
      this.reverb.connect(ret).connect(this.mk);
      this.shotBus = ctx.createGain(); this.shotBus.connect(this.master);
      this.previewBus = ctx.createGain(); this.previewBus.connect(this.mk);
      this.silent = silentWavURL();
      this.keep = new Audio(this.silent);
      this.keep.loop = true;
      this.keep.setAttribute('playsinline', '');
      ctx.onstatechange = () => this.onstate && this.onstate(ctx.state);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
    this.holdAudio(true);
    // iOS solo deja sonar elementos <audio> «bendecidos» por un toque: preparo unos cuantos
    if (!this.pool) {
      this.pool = [];
      for (let k = 0; k < 4; k++) {
        const el = new Audio(this.silent); el.setAttribute('playsinline', ''); el.loop = true;
        el.play().then(() => el.pause()).catch(() => { });
        this.pool.push(el);
      }
    }
    return this.ctx;
  }

  holdAudio(on) {
    if (!this.keep) return;
    if (on) this.keep.play().catch(() => { });
    else this.keep.pause();
  }

  idle() { return !this.session && !this.previews.size && !this.breathPv; }
  maybeRelease(ms) { setTimeout(() => this.idle() && this.holdAudio(false), ms); }

  isLongUser(id) { const u = this.userMeta.get(id); return !!u && u.duration > LONG; }
  isStream(id) { return this.isLongUser(id) || MUSIC.some(m => m.id === id); }

  mediaEl() {
    const el = (this.pool && this.pool.pop()) || Object.assign(new Audio(), { loop: true });
    el.setAttribute('playsinline', '');
    if (!el._node) el._node = this.ctx.createMediaElementSource(el);
    return el;
  }

  releaseEl(el) {
    el.pause();
    try { el._node.disconnect(); } catch { }
    if (el._url) { URL.revokeObjectURL(el._url); el._url = null; }
    el.src = this.silent;
    (this.pool ||= []).push(el);
  }

  async streamBlob(id) {
    if (id.startsWith('u_')) return (await userSounds.get(id)).blob;
    const m = MUSIC.find(x => x.id === id);
    const r = await fetch(m.file);
    if (!r.ok) throw new Error('No se pudo cargar ' + id);
    return await r.blob();
  }

  async decode(id) {
    let arr;
    if (id.startsWith('u_')) {
      const rec = await userSounds.get(id);
      if (!rec) throw new Error('Sonido no encontrado');
      arr = await rec.blob.arrayBuffer();
    } else {
      const r = await fetch(WH[id] ? `sounds/wh/${WH[id].file}.m4a` : `sounds/${id}.m4a`);
      if (!r.ok) throw new Error('No se pudo cargar ' + id);
      arr = await r.arrayBuffer();
    }
    return await this.ctx.decodeAudioData(arr);
  }

  loopBuffer(id) {
    if (this.loops.has(id)) {
      const p = this.loops.get(id);
      this.loops.delete(id); this.loops.set(id, p);  // marcar como reciente
      return p;
    }
    const p = this.decode(id).then(b => makeLoop(this.ctx, b, 2.5));
    p.catch(() => this.loops.delete(id));
    this.loops.set(id, p);
    this.evict();
    return p;
  }

  evict() {
    const used = new Set([...this.previews.keys(), ...(this.session ? this.session.ids : []), ...(this.loading || [])]);
    for (const k of this.loops.keys()) {
      if (this.loops.size <= MAX_CACHED) break;
      if (!used.has(k)) this.loops.delete(k);
    }
  }

  // Sonidos de un golpe: tus grabaciones, gongs sintetizados o audios propios.
  shotBuffer(id) {
    if (id === 'bell') id = 'rin';
    if (!this.shots.has(id)) {
      const p = WH[id] ? this.decode(id)
        : id.startsWith('u_') ? this.decode(id).then(b => trimLead(this.ctx, b))
          : renderGong(id, this.ctx.sampleRate);
      p.catch(() => this.shots.delete(id));
      this.shots.set(id, p);
    }
    return this.shots.get(id);
  }

  forgetUser(id) { this.loops.delete(id); this.shots.delete(id); }

  async makeLayer(id, bus, t0, t1, reg, pre) {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(bus);
    const tone = TONE_BUILDERS[id];
    if (tone) {
      await prepareTone(id, ctx);
      tone(ctx, g, t0, t1, reg);
      if (TONE_SEND[id]) { const sg = ctx.createGain(); sg.gain.value = TONE_SEND[id]; g.connect(sg).connect(this.reverb); }
      return { gain: g };
    }
    if (this.isStream(id)) {
      const blob = pre instanceof Blob ? pre : await this.streamBlob(id);
      const el = this.mediaEl();
      el._url = URL.createObjectURL(blob);
      el.src = el._url; el.loop = true; el.currentTime = 0;
      el._node.connect(g);
      const media = { play: () => el.play().catch(() => { }), pause: () => el.pause() };
      reg.push({ stop: () => this.releaseEl(el) });
      return { gain: g, media };
    }
    const buf = pre || await this.loopBuffer(id);
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    s.connect(g);
    s.start(Math.max(t0, ctx.currentTime), Math.random() * buf.duration);
    s.stop(t1);
    reg.push(s);
    return { gain: g };
  }

  // Un golpe de sonido. tail < 100 recorta la cola de reverb de la grabación.
  shot(buf, at, dest, gain, reg, tail = 100) {
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = gain;
    if (tail < 100) {
      g.gain.setValueAtTime(gain, at + 0.45);
      g.gain.setTargetAtTime(0, at + 0.45, 0.04 + 1.1 * Math.pow(tail / 100, 2));
    }
    s.connect(g).connect(dest);
    s.start(at);
    reg.push(s);
    return at + buf.duration;
  }

  shotGain(id, vol) { return perceptual(vol / 100) * ((WH[id] && WH[id].gain) || 0.8); }

  async playShot(id, vol = 80) {
    this.unlock();
    const buf = await this.shotBuffer(id);
    this.shot(buf, this.ctx.currentTime + 0.05, this.shotBus, this.shotGain(id, vol), []);
  }

  // Programa los sonidos de coger y soltar aire a partir de t0.
  scheduleBreaths(evs, t0, s, clipBus, bufs, reg) {
    const g = this.shotGain('inhale', s.vols.breath);
    const tail = s.tail ?? 100;
    if (s.breathClips !== false) {
      for (const e of evs) {
        if (e.type === 'end') continue;
        this.shot(bufs[e.type === 'in' ? 'inhale' : 'exhale'], t0 + e.t, clipBus, g, reg, tail);
      }
    }
  }

  // ---------- Sesión ----------
  async start(s, onProgress) {
    this.stop(true);
    this.breathStop();
    const ctx = this.unlock();
    const P = plan(s);
    const mixes = P.periods.map(p => p.mix).filter(m => m && m.sound);
    const ids = [...new Set(mixes.map(m => m.sound))];
    const shotIds = new Set(['inhale', 'exhale']);
    P.cues.forEach(c => {
      if (c.kind === 'gong') { const gs = s.gongs[c.g]; if (gs.on) shotIds.add(gs.type); }
      else shotIds.add(c.id);
    });
    const loadIds = ids.filter(id => !TONE_BUILDERS[id] && !this.isStream(id));
    const streamIds = ids.filter(id => this.isStream(id));
    let done = 0;
    const total = loadIds.length + shotIds.size + streamIds.length || 1;
    const tick = () => onProgress && onProgress(++done / total);
    this.loading = ids;
    const sbufs = {}, lbufs = {};
    await Promise.all([
      ...loadIds.map(id => this.loopBuffer(id).then(b => { lbufs[id] = b; tick(); })),
      ...[...shotIds].map(id => this.shotBuffer(id).then(b => { sbufs[id] = b; tick(); })),
      ...streamIds.map(id => this.streamBlob(id).then(b => { lbufs[id] = b; tick(); })),
      ...ids.filter(id => TONE_BUILDERS[id]).map(id => prepareTone(id, ctx)),
      s.music ? prepareBreathMusic(s.music, ctx) : null,
    ]);
    sbufs.bell = sbufs.bell || sbufs.rin;

    const prep = s.prep || 0, tail = 20;
    const t0 = ctx.currentTime + 0.8 + prep;
    const end = t0 + P.D;
    const openMax = (s.openMax || 20) * 60;
    const tStop = P.open ? end + openMax + 2 : end + tail + 1;
    const reg = [], medias = [];
    const bus = ctx.createGain(); bus.connect(this.mk);
    const sbus = ctx.createGain(); sbus.connect(this.shotBus);
    this.master.gain.setValueAtTime((s.master ?? 90) / 100, ctx.currentTime);

    // Respiraciones, voces, gongs
    this.scheduleBreaths(P.breaths, t0, s, sbus, sbufs, reg);
    for (const c of P.cues) {
      if (c.kind === 'gong') {
        const gs = s.gongs[c.g];
        if (gs.on) this.shot(sbufs[gs.type], t0 + c.t, sbus, this.shotGain(gs.type, gs.vol), reg);
      } else if (c.kind === 'voice') {
        this.shot(sbufs[c.id], t0 + c.t, sbus, this.shotGain(c.id === 'bell' ? 'rin' : c.id, c.id === 'bell' ? s.vols.voice * 0.8 : s.vols.voice), reg);
      } else this.shot(sbufs[c.id], t0 + c.t, sbus, this.shotGain(c.id, s.vols.breath), reg, s.tail ?? 100);
    }

    // Música que respira
    if (s.music && BREATH_MUSIC[s.music]) {
      const mg = ctx.createGain(); mg.gain.value = perceptual((s.musicVol ?? 50) / 100); mg.connect(bus);
      const send = ctx.createGain(); send.gain.value = 0.6; mg.connect(send).connect(this.reverb);
      BREATH_MUSIC[s.music](ctx, mg, P.breaths.map(e => ({ ...e, t: t0 + e.t })), t0 - 0.05, Math.min(tStop, end + 30), reg);
    }

    // Fondos: cada sonido es una capa cuyo volumen sigue los periodos (respiración / apnea)
    const trans = Math.max(0.5, s.trans ?? 6);
    for (const id of ids) {
      const L = await this.makeLayer(id, bus, t0 - prep - 0.1, tStop, reg, lbufs[id]);
      if (L.media) medias.push(L.media);
      const vols = P.periods.map(p => (p.mix && p.mix.sound === id ? p.mix.vol : 0) / 100);
      const gp = L.gain.gain;
      // Entrada suave durante la preparación (o justo al empezar, si no hay preparación)
      const fs = Math.max(ctx.currentTime + 0.05, t0 - Math.min(prep, 10));
      gp.setValueAtTime(0, ctx.currentTime);
      if (vols[0] > 0) gp.setValueCurveAtTime(curve(0, vols[0]), fs, Math.max(2, t0 - fs));
      for (let i = 1; i < P.periods.length; i++) {
        if (vols[i] === vols[i - 1]) continue;
        const nextStart = i + 1 < P.periods.length ? P.periods[i + 1].start : (P.open ? Infinity : P.D);
        const tr = Math.min(trans, (nextStart - P.periods[i].start) * 0.9);
        gp.setValueCurveAtTime(curve(vols[i - 1], vols[i]), t0 + P.periods[i].start, tr);
      }
      const vl = vols[vols.length - 1];
      if (vl > 0) {
        if (P.open) gp.setValueCurveAtTime(curve(vl, 0), tStop - 62, 60);
        else gp.setValueCurveAtTime(curve(vl, 0), end, tail);
      }
    }
    medias.forEach(m => m.play());
    this.session = { s, P, t0, end, tStop, prep, reg, bus, sbus, medias, ids, paused: false, released: null, fade: 0 };
    this.loading = null;
    return this.session;
  }

  status() {
    const S = this.session;
    if (!S) return null;
    const now = this.ctx.currentTime;
    const e = now - S.t0;
    const base = { elapsed: e, paused: S.paused, ctxState: this.ctx.state };
    if (S.released != null) return { ...base, state: now < S.released + S.fade ? 'ending' : 'done' };
    if (e < 0) return { ...base, state: 'prep', prepLeft: -e };
    if (now >= S.tStop) return { ...base, state: 'done' };
    const seg = S.P.segs.find(g => e >= g.start && e < g.end);
    if (!seg) return { ...base, state: 'tail' };
    const r = { ...base, state: 'run', seg, inSeg: e - seg.start };
    if (seg.kind === 'breath') {
      const cyc = S.s.inhale + S.s.exhale;
      const idx = Math.min(seg.N - 1, Math.floor(r.inSeg / cyc));
      const w = r.inSeg - idx * cyc;
      r.k = idx + 1;
      r.phase = w < S.s.inhale ? 'in' : 'out';
      r.p = r.phase === 'in' ? w / S.s.inhale : (w - S.s.inhale) / S.s.exhale;
    }
    return r;
  }

  // Apnea libre: el usuario toca la pantalla y todo se va en un fundido largo.
  release(fade = 15) {
    const S = this.session;
    if (!S || S.released != null) return null;
    const ctx = this.ctx, now = ctx.currentTime;
    if (ctx.state !== 'running') ctx.resume().catch(() => { });
    S.released = now; S.fade = fade;
    for (const b of [S.bus, S.sbus]) {
      const v = b.gain.value;
      b.gain.cancelScheduledValues(now);
      b.gain.setValueAtTime(v, now);
      b.gain.setValueCurveAtTime(curve(Math.sqrt(v), 0), now + 0.02, fade);
    }
    setTimeout(() => { if (this.session === S) this.stop(true); }, fade * 1000 + 400);
    const open = S.P.segs.find(g => g.open);
    return open ? now - (S.t0 + open.start) : null;
  }

  async pause() {
    const S = this.session; if (!S) return;
    S.paused = true; S.medias.forEach(m => m.pause());
    await this.ctx.suspend();
  }

  async resume() {
    const S = this.session; if (!S) return;
    this.unlock();
    S.paused = false; S.medias.forEach(m => m.play());
    await this.ctx.resume();
  }

  stop(immediate = false) {
    const S = this.session;
    if (!S) return;
    this.session = null;
    const ctx = this.ctx;
    if (ctx.state !== 'running') ctx.resume().catch(() => { });
    const now = ctx.currentTime, f = immediate ? 0.05 : 1.6;
    for (const b of [S.bus, S.sbus]) {
      b.gain.cancelScheduledValues(now);
      b.gain.setValueAtTime(b.gain.value, now);
      b.gain.linearRampToValueAtTime(0, now + f);
    }
    S.medias.forEach(m => m.pause());
    setTimeout(() => { stopAll(S.reg); S.bus.disconnect(); S.sbus.disconnect(); }, f * 1000 + 120);
    this.maybeRelease(f * 1000 + 200);
  }

  // ---------- Probar el ritmo (editor) ----------
  async breathTry(s) {
    this.breathStop(true);
    const ctx = this.unlock();
    const tok = this.breathPv = { reg: [] };
    const [inh, exh] = await Promise.all([this.shotBuffer('inhale'), this.shotBuffer('exhale')]);
    if (s.music) await prepareBreathMusic(s.music, ctx);
    if (this.breathPv !== tok) return null;
    const N = 40, evs = [];
    for (let k = 1; k <= N; k++) {
      const t = (k - 1) * (s.inhale + s.exhale);
      evs.push({ t, type: 'in', k, N, dur: s.inhale }, { t: t + s.inhale, type: 'out', k, N, dur: s.exhale });
    }
    const t0 = ctx.currentTime + 0.15, t1 = t0 + N * (s.inhale + s.exhale);
    const bus = ctx.createGain(); bus.connect(this.shotBus);
    const mbus = ctx.createGain(); mbus.connect(this.mk);
    this.master.gain.setValueAtTime((s.master ?? 90) / 100, ctx.currentTime);
    this.scheduleBreaths(evs, t0, s, bus, { inhale: inh, exhale: exh }, tok.reg);
    if (s.music && BREATH_MUSIC[s.music]) {
      const mg = ctx.createGain(); mg.gain.value = perceptual((s.musicVol ?? 50) / 100); mg.connect(mbus);
      const send = ctx.createGain(); send.gain.value = 0.6; mg.connect(send).connect(this.reverb);
      BREATH_MUSIC[s.music](ctx, mg, evs.map(e => ({ ...e, t: t0 + e.t })), t0 - 0.05, t1 + 3, tok.reg);
    }
    Object.assign(tok, { t0, t1, bus, mbus, cyc: s.inhale + s.exhale, inhale: s.inhale });
    return tok;
  }

  breathStop(immediate) {
    const P = this.breathPv;
    if (!P) return;
    this.breathPv = null;
    if (P.bus) {
      const now = this.ctx.currentTime, f = immediate ? 0.05 : 0.6;
      for (const b of [P.bus, P.mbus]) { b.gain.cancelScheduledValues(now); b.gain.setValueAtTime(b.gain.value, now); b.gain.linearRampToValueAtTime(0, now + f); }
      setTimeout(() => { stopAll(P.reg); P.bus.disconnect(); P.mbus.disconnect(); }, f * 1000 + 100);
    }
    this.maybeRelease(800);
  }

  // ---------- Escucha previa (biblioteca y selector) ----------
  async previewSet(id, vol) {
    const ctx = this.unlock();
    let P = this.previews.get(id);
    if (!P) {
      if (vol <= 0) return;
      P = { vol, reg: [], loading: true };
      this.previews.set(id, P);
      try {
        const L = await this.makeLayer(id, this.previewBus, ctx.currentTime + 0.05, ctx.currentTime + 7200, P.reg);
        if (this.previews.get(id) !== P) { stopAll(P.reg); return; }
        P.gain = L.gain; P.media = L.media; P.loading = false;
        if (P.media) P.media.play();
      } catch (e) {
        this.previews.delete(id);
        throw e;
      }
    }
    P.vol = vol;
    if (P.loading) return;
    const gp = P.gain.gain, now = ctx.currentTime;
    gp.cancelScheduledValues(now);
    gp.setValueAtTime(gp.value, now);
    gp.setTargetAtTime(perceptual(P.vol / 100), now, 0.3);
  }

  previewStop(id) {
    const P = this.previews.get(id);
    if (!P) return;
    this.previews.delete(id);
    if (P.gain) {
      const gp = P.gain.gain, now = this.ctx.currentTime;
      gp.cancelScheduledValues(now); gp.setValueAtTime(gp.value, now); gp.setTargetAtTime(0, now, 0.25);
    }
    setTimeout(() => { stopAll(P.reg); if (P.media) P.media.pause(); P.gain && P.gain.disconnect(); }, 1500);
    this.maybeRelease(1600);
  }

  previewStopAll() { [...this.previews.keys()].forEach(id => this.previewStop(id)); }
  isPreviewing(id) { return this.previews.has(id); }
}
