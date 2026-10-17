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
// Ensō a pincel, espejo del de Petiz, con dos ondas de aliento dentro (trazos generados con grosor variable)
const LOGO = `<svg class="enso" viewBox="0 0 100 100"><defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3ead8"/><stop offset="1" stop-color="#c9bda5"/></linearGradient></defs><circle cx="30.4" cy="18.62" r="3.5" fill="#efe5d2"/><path d="M28.49 15.69L27.28 16.28L26.04 16.96L24.82 17.68L23.62 18.45L22.44 19.26L21.29 20.12L20.21 21.05L19.22 22.09L18.27 23.17L17.36 24.27L16.49 25.41L15.66 26.57L14.87 27.77L14.12 28.99L13.41 30.24L12.74 31.51L12.12 32.8L11.55 34.11L11.02 35.45L10.54 36.8L10.1 38.16L9.71 39.54L9.37 40.94L9.07 42.34L8.83 43.76L8.63 45.18L8.49 46.61L8.39 48.04L8.34 49.47L8.34 50.91L8.39 52.34L8.5 53.78L8.65 55.21L8.84 56.63L9.09 58.04L9.39 59.45L9.74 60.85L10.13 62.23L10.57 63.6L11.06 64.95L11.59 66.28L12.17 67.6L12.8 68.89L13.47 70.17L14.18 71.42L14.94 72.64L15.74 73.84L16.58 75L17.45 76.14L18.37 77.25L19.33 78.33L20.32 79.37L21.35 80.38L22.41 81.35L23.5 82.28L24.63 83.18L25.79 84.04L26.97 84.85L28.19 85.63L29.43 86.36L30.69 87.05L31.98 87.7L33.29 88.3L34.62 88.85L35.97 89.36L37.33 89.82L38.71 90.24L40.1 90.6L41.51 90.92L42.92 91.19L44.35 91.41L45.78 91.58L47.21 91.7L48.65 91.78L50.09 91.8L51.53 91.77L52.97 91.69L54.41 91.57L55.84 91.39L57.26 91.16L58.67 90.89L60.08 90.57L61.47 90.2L62.85 89.78L64.21 89.31L65.56 88.8L66.88 88.24L68.19 87.63L69.48 86.98L70.74 86.29L71.98 85.55L73.19 84.77L74.37 83.95L75.53 83.09L76.65 82.19L77.74 81.25L78.8 80.27L79.83 79.26L80.82 78.21L81.77 77.13L82.68 76.02L83.56 74.88L84.39 73.7L85.19 72.5L85.94 71.28L86.65 70.02L87.31 68.75L87.94 67.45L88.51 66.13L89.04 64.79L89.52 63.44L89.99 62.07L90.28 60.66L90.51 59.24L90.7 57.82L90.83 56.39L90.92 54.97L90.96 53.55L90.95 52.13L90.89 50.71L90.78 49.31L90.63 47.91L90.42 46.52L90.17 45.14L89.88 43.77L89.53 42.42L89.15 41.09L88.71 39.77L88.24 38.47L87.72 37.2L87.16 35.94L86.56 34.71L85.92 33.5L85.23 32.32L84.52 31.16L83.76 30.04L82.97 28.94L82.14 27.87L81.28 26.83L80.38 25.83L79.46 24.86L78.5 23.93L77.52 23.03L76.51 22.16L75.47 21.34L74.41 20.55L73.32 19.8L72.21 19.08L71.09 18.41L69.94 17.78L68.77 17.19L67.59 16.64L66.39 16.13L65.18 15.66L63.96 15.23L62.73 14.84L61.49 14.49L60.23 14.19L58.98 13.92L57.72 13.69L57.66 13.93L58.89 14.27L60.1 14.66L61.29 15.1L62.46 15.58L63.61 16.1L64.74 16.66L65.84 17.27L66.92 17.91L67.98 18.58L69 19.29L70 20.04L70.97 20.82L71.9 21.63L72.81 22.48L73.68 23.35L74.52 24.25L75.33 25.17L76.1 26.13L76.83 27.1L77.53 28.1L78.19 29.12L78.81 30.16L79.39 31.22L79.94 32.3L80.44 33.39L80.9 34.49L81.33 35.61L81.71 36.74L82.05 37.87L82.35 39.02L82.61 40.17L82.83 41.33L83.01 42.49L83.14 43.65L83.24 44.81L83.29 45.97L83.3 47.13L83.28 48.29L83.21 49.43L83.1 50.58L82.95 51.71L82.76 52.84L82.54 53.95L82.27 55.05L81.97 56.14L81.63 57.22L81.26 58.27L80.85 59.31L80.54 60.38L80.16 61.43L79.74 62.46L79.29 63.47L78.81 64.47L78.29 65.46L77.74 66.42L77.15 67.37L76.54 68.29L75.89 69.19L75.21 70.07L74.5 70.93L73.77 71.76L73 72.56L72.21 73.34L71.39 74.09L70.54 74.81L69.68 75.5L68.78 76.17L67.87 76.8L66.94 77.39L65.98 77.96L65.01 78.49L64.02 78.99L63.01 79.46L61.98 79.89L60.95 80.28L59.9 80.64L58.84 80.96L57.76 81.25L56.68 81.5L55.59 81.71L54.5 81.88L53.39 82.02L52.29 82.12L51.18 82.18L50.07 82.2L48.96 82.19L47.85 82.13L46.75 82.04L45.64 81.91L44.55 81.74L43.46 81.53L42.37 81.29L41.3 81.01L40.23 80.69L39.18 80.34L38.14 79.95L37.12 79.53L36.1 79.07L35.11 78.57L34.13 78.05L33.17 77.48L32.24 76.89L31.32 76.26L30.42 75.61L29.55 74.92L28.7 74.2L27.88 73.45L27.08 72.68L26.31 71.88L25.57 71.05L24.85 70.2L24.17 69.32L23.52 68.42L22.89 67.5L22.3 66.56L21.75 65.6L21.22 64.62L20.73 63.62L20.28 62.6L19.86 61.57L19.47 60.53L19.12 59.47L18.81 58.4L18.54 57.32L18.3 56.23L18.1 55.14L17.93 54.04L17.81 52.93L17.72 51.82L17.67 50.71L17.66 49.59L17.69 48.48L17.76 47.36L17.86 46.25L18.01 45.15L18.19 44.05L18.41 42.95L18.66 41.87L18.96 40.79L19.29 39.72L19.66 38.67L20.06 37.63L20.5 36.6L20.97 35.59L21.48 34.6L22.02 33.62L22.6 32.66L23.21 31.72L23.85 30.81L24.52 29.92L25.23 29.05L25.96 28.2L26.72 27.38L27.44 26.52L28.16 25.64L28.91 24.78L29.7 23.94L30.52 23.13L31.37 22.35L32.3 21.56Z" fill="url(#eg)"/><path d="M69.31 77.29L70.31 76.66L71.26 75.96L72.19 75.22L73.09 74.44L73.95 73.63L74.79 72.79L75.6 71.91L76.37 71.01L77.11 70.07L77.82 69.12L78.49 68.13L79.12 67.12L79.72 66.09L80.28 65.04L80.8 63.96L81.29 62.87L81.73 61.76L82.13 60.64L82.5 59.5L82.82 58.35L83.1 57.19L83.33 56.01L83.53 54.83L83.68 53.65L83.79 52.46L83.85 51.26L83.87 50.07L83.85 48.87L83.79 47.68L83.68 46.49L83.53 45.3L83.33 44.12L83.1 42.95L82.82 41.79L82.5 40.64L82.14 39.5L81.74 38.38L81.29 37.27L80.81 36.18L80.29 35.11L79.73 34.06L79.13 33.03L78.5 32.02L77.83 31.04L77.12 30.09L76.38 29.16L75.61 28.26L74.8 27.39L73.95 26.56L73.05 25.79L73.02 25.83L73.79 26.72L74.57 27.6L75.32 28.51L76.03 29.43L76.72 30.38L77.38 31.35L78 32.34L78.59 33.35L79.14 34.38L79.66 35.42L80.14 36.48L80.58 37.56L80.99 38.65L81.36 39.76L81.69 40.87L81.98 42L82.24 43.14L82.45 44.28L82.63 45.43L82.76 46.58L82.86 47.74L82.91 48.9L82.93 50.07L82.9 51.23L82.84 52.39L82.73 53.55L82.59 54.7L82.41 55.85L82.18 56.99L81.92 58.12L81.62 59.24L81.28 60.36L80.9 61.46L80.49 62.54L80.04 63.62L79.55 64.67L79.02 65.71L78.46 66.73L77.87 67.73L77.24 68.72L76.57 69.68L75.88 70.61L75.15 71.53L74.39 72.42L73.6 73.28L72.78 74.12L71.94 74.93L71.07 75.72L70.17 76.48L69.28 77.25Z" fill="url(#eg)" opacity=".85"/><path d="M80 77.09L80.76 76.33L81.47 75.53L82.16 74.7L82.82 73.86L83.46 72.99L84.07 72.11L84.66 71.21L85.22 70.29L85.76 69.36L86.27 68.41L86.76 67.45L87.22 66.48L87.65 65.49L88.06 64.49L88.44 63.48L88.79 62.46L89.11 61.43L89.41 60.4L89.67 59.35L89.91 58.3L90.12 57.24L90.3 56.17L90.45 55.11L90.57 54.03L90.67 52.96L90.73 51.88L90.77 50.8L90.77 49.72L90.75 48.64L90.69 47.57L90.61 46.49L90.5 45.42L90.35 44.35L90.18 43.28L89.98 42.22L89.76 41.17L89.5 40.12L89.21 39.08L88.9 38.05L88.56 37.03L88.19 36.02L87.79 35.02L87.36 34.03L86.91 33.05L86.43 32.09L85.93 31.14L85.4 30.21L84.84 29.29L84.25 28.4L83.61 27.54L83.57 27.56L84.09 28.49L84.62 29.42L85.13 30.36L85.62 31.31L86.08 32.27L86.52 33.23L86.93 34.21L87.32 35.2L87.69 36.2L88.03 37.21L88.34 38.22L88.63 39.25L88.89 40.27L89.12 41.31L89.33 42.35L89.51 43.39L89.66 44.44L89.79 45.5L89.89 46.55L89.96 47.61L90.01 48.67L90.03 49.73L90.02 50.79L89.98 51.85L89.92 52.9L89.83 53.96L89.71 55.01L89.57 56.06L89.4 57.11L89.2 58.15L88.97 59.18L88.72 60.21L88.44 61.24L88.14 62.25L87.81 63.26L87.45 64.26L87.07 65.25L86.66 66.23L86.23 67.2L85.78 68.16L85.29 69.11L84.79 70.04L84.26 70.96L83.71 71.87L83.13 72.77L82.54 73.65L81.92 74.52L81.28 75.37L80.62 76.21L79.97 77.06Z" fill="url(#eg)" opacity=".85"/><path d="M85.73 52.6L85.84 51.69L85.9 50.78L85.93 49.87L85.93 48.96L85.91 48.05L85.86 47.14L85.79 46.23L85.7 45.32L85.58 44.41L85.44 43.51L85.27 42.61L85.08 41.72L84.87 40.83L84.63 39.95L84.37 39.07L84.09 38.2L83.78 37.33L83.46 36.48L83.11 35.63L82.73 34.8L82.34 33.97L81.93 33.15L81.49 32.35L81.03 31.56L80.55 30.77L80.06 30.01L79.54 29.25L79 28.51L78.45 27.78L77.87 27.07L77.28 26.37L76.67 25.69L76.04 25.02L75.39 24.38L74.73 23.74L74.05 23.13L73.36 22.54L72.65 21.96L71.92 21.4L71.18 20.86L70.43 20.34L69.67 19.84L68.89 19.36L68.1 18.91L67.3 18.47L66.48 18.06L65.66 17.67L64.82 17.3L63.98 16.96L63.12 16.66L63.1 16.71L63.92 17.1L64.74 17.49L65.55 17.89L66.35 18.31L67.14 18.75L67.92 19.21L68.69 19.69L69.44 20.18L70.19 20.69L70.92 21.22L71.64 21.77L72.34 22.34L73.03 22.92L73.7 23.52L74.36 24.13L75.01 24.76L75.63 25.41L76.25 26.07L76.84 26.75L77.42 27.44L77.98 28.14L78.52 28.86L79.05 29.59L79.56 30.34L80.05 31.09L80.52 31.86L80.97 32.64L81.4 33.43L81.81 34.23L82.2 35.04L82.58 35.86L82.93 36.69L83.26 37.53L83.57 38.38L83.86 39.23L84.13 40.09L84.38 40.96L84.6 41.83L84.81 42.71L84.99 43.59L85.16 44.48L85.3 45.37L85.41 46.27L85.51 47.17L85.59 48.07L85.64 48.97L85.67 49.87L85.69 50.78L85.68 51.69L85.68 52.6Z" fill="url(#eg)" opacity=".85"/><path d="M30.48 47.69L31.01 47.5L31.5 47.27L31.98 47.04L32.45 46.82L32.9 46.61L33.34 46.42L33.77 46.25L34.18 46.1L34.58 45.98L34.97 45.89L35.34 45.82L35.69 45.78L36.03 45.76L36.35 45.77L36.67 45.8L36.98 45.85L37.28 45.92L37.59 46.02L37.91 46.13L38.23 46.27L38.56 46.44L38.9 46.62L39.26 46.83L39.62 47.07L40 47.32L40.39 47.6L40.78 47.89L41.19 48.19L41.61 48.51L42.04 48.84L42.47 49.17L42.92 49.51L43.38 49.84L43.85 50.17L44.34 50.49L44.84 50.8L45.35 51.1L45.88 51.37L46.42 51.62L46.98 51.85L47.56 52.04L48.16 52.19L48.76 52.31L49.38 52.38L50 52.4L50.62 52.38L51.24 52.31L51.84 52.19L52.44 52.04L53.02 51.85L53.58 51.62L54.12 51.37L54.65 51.1L55.16 50.8L55.66 50.49L56.15 50.17L56.62 49.84L57.08 49.51L57.53 49.17L57.96 48.84L58.39 48.51L58.81 48.19L59.22 47.89L59.61 47.6L60 47.32L60.38 47.07L60.74 46.83L61.1 46.62L61.44 46.44L61.77 46.27L62.09 46.13L62.41 46.02L62.72 45.92L63.02 45.85L63.33 45.8L63.65 45.77L63.97 45.76L64.31 45.78L64.66 45.82L65.03 45.89L65.42 45.98L65.82 46.1L66.23 46.25L66.66 46.42L67.1 46.61L67.55 46.82L68.02 47.04L68.5 47.27L68.99 47.5L69.52 47.69L70.48 46.31L70.12 45.88L69.73 45.49L69.31 45.11L68.89 44.74L68.45 44.39L68.01 44.06L67.55 43.74L67.07 43.44L66.58 43.16L66.08 42.92L65.56 42.7L65.02 42.51L64.47 42.37L63.91 42.26L63.33 42.2L62.75 42.18L62.17 42.21L61.59 42.28L61.02 42.38L60.45 42.53L59.89 42.71L59.35 42.92L58.81 43.15L58.29 43.41L57.78 43.68L57.27 43.96L56.78 44.26L56.3 44.56L55.83 44.86L55.37 45.16L54.92 45.46L54.48 45.74L54.05 46.01L53.63 46.27L53.23 46.51L52.84 46.73L52.46 46.92L52.1 47.09L51.76 47.23L51.43 47.35L51.12 47.44L50.82 47.51L50.54 47.56L50.27 47.59L50 47.6L49.73 47.59L49.46 47.56L49.18 47.51L48.88 47.44L48.57 47.35L48.24 47.23L47.9 47.09L47.54 46.92L47.16 46.73L46.77 46.51L46.37 46.27L45.95 46.01L45.52 45.74L45.08 45.46L44.63 45.16L44.17 44.86L43.7 44.56L43.22 44.26L42.73 43.96L42.22 43.68L41.71 43.41L41.19 43.15L40.65 42.92L40.11 42.71L39.55 42.53L38.98 42.38L38.41 42.28L37.83 42.21L37.25 42.18L36.67 42.2L36.09 42.26L35.53 42.37L34.98 42.51L34.44 42.7L33.92 42.92L33.42 43.16L32.93 43.44L32.45 43.74L31.99 44.06L31.55 44.39L31.11 44.74L30.69 45.11L30.27 45.49L29.88 45.88L29.52 46.31Z" fill="url(#eg)"/><path d="M38.37 60.47L38.7 60.34L39 60.19L39.29 60.04L39.57 59.9L39.85 59.76L40.12 59.64L40.37 59.53L40.62 59.44L40.85 59.36L41.07 59.31L41.28 59.27L41.48 59.25L41.66 59.24L41.84 59.25L42 59.28L42.16 59.31L42.32 59.36L42.48 59.42L42.65 59.49L42.82 59.58L43 59.68L43.19 59.8L43.39 59.93L43.6 60.08L43.82 60.25L44.04 60.43L44.27 60.62L44.51 60.83L44.76 61.04L45.02 61.25L45.28 61.48L45.55 61.7L45.82 61.93L46.11 62.15L46.4 62.37L46.71 62.58L47.03 62.78L47.35 62.97L47.7 63.15L48.05 63.3L48.42 63.44L48.8 63.55L49.19 63.63L49.59 63.68L50 63.7L50.41 63.68L50.81 63.63L51.2 63.55L51.58 63.44L51.95 63.3L52.3 63.15L52.65 62.97L52.97 62.78L53.29 62.58L53.6 62.37L53.89 62.15L54.18 61.93L54.45 61.7L54.72 61.48L54.98 61.25L55.24 61.04L55.49 60.83L55.73 60.62L55.96 60.43L56.18 60.25L56.4 60.08L56.61 59.93L56.81 59.8L57 59.68L57.18 59.58L57.35 59.49L57.52 59.42L57.68 59.36L57.84 59.31L58 59.28L58.16 59.25L58.34 59.24L58.52 59.25L58.72 59.27L58.93 59.31L59.15 59.36L59.38 59.44L59.63 59.53L59.88 59.64L60.15 59.76L60.43 59.9L60.71 60.04L61 60.19L61.3 60.34L61.63 60.47L62.37 59.53L62.16 59.24L61.93 58.98L61.69 58.72L61.44 58.48L61.18 58.24L60.92 58.01L60.64 57.79L60.35 57.59L60.05 57.4L59.74 57.23L59.42 57.08L59.08 56.95L58.73 56.84L58.37 56.77L58 56.72L57.63 56.71L57.25 56.73L56.88 56.78L56.51 56.86L56.15 56.96L55.8 57.08L55.46 57.23L55.13 57.39L54.8 57.56L54.48 57.75L54.18 57.94L53.87 58.14L53.58 58.34L53.3 58.55L53.02 58.75L52.74 58.94L52.48 59.13L52.22 59.31L51.98 59.48L51.74 59.63L51.51 59.77L51.29 59.9L51.09 60L50.9 60.09L50.72 60.16L50.55 60.21L50.4 60.25L50.26 60.28L50.13 60.3L50 60.3L49.87 60.3L49.74 60.28L49.6 60.25L49.45 60.21L49.28 60.16L49.1 60.09L48.91 60L48.71 59.9L48.49 59.77L48.26 59.63L48.02 59.48L47.78 59.31L47.52 59.13L47.26 58.94L46.98 58.75L46.7 58.55L46.42 58.34L46.13 58.14L45.82 57.94L45.52 57.75L45.2 57.56L44.87 57.39L44.54 57.23L44.2 57.08L43.85 56.96L43.49 56.86L43.12 56.78L42.75 56.73L42.37 56.71L42 56.72L41.63 56.77L41.27 56.84L40.92 56.95L40.58 57.08L40.26 57.23L39.95 57.4L39.65 57.59L39.36 57.79L39.08 58.01L38.82 58.24L38.56 58.48L38.31 58.72L38.07 58.98L37.84 59.24L37.63 59.53Z" fill="url(#eg)" opacity=".7"/></svg>`;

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
