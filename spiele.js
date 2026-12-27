'use strict';
/* Regeln und Physik aller Minispiele. Greift nie auf Bildschirm oder Netz zu.
   Welt: Mitte (0,0), ungefähr -300..300 in beide Richtungen, 60 Schritte pro Sekunde.
   Ein Minispiel ist ein Eintrag in GAMES mit
     name, goal, act, time   Texte und Dauer in Sekunden
     surv | sum | two        Überleben | Team-Punkte addieren | immer zwei Teams
     init, step, val, show   Aufbau, ein Schritt, Wertung, Text für die Anzeige
     bot                     liefert [x, y, Aktion] für Computergegner */
const TAU = Math.PI * 2, DT = 1 / 60, H = Math.hypot;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const turn = (a, b) => { let d = (a - b) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };
const GAMES = {};
const BOSSY = ['schubs', 'panzer', 'farbe', 'schnee'];

/* Stärke des Bosses je Zahl der Gegner: Leben, Pinselgröße, Schutzzeit nach Treffer, Gewicht */
const BOSS = { panzer: [3, 3, 6, 8, 10, 13], farbe: [1, 1.2, 1.72, 2.4, 2.95, 3.25], schnee: [95, 60, 45, 36, 31, 31], schubs: [1, 1.2, 1.6, 2.05, 2.5, 3] };
/* Eingaben sind eine kleine Zahl: 0 = nichts, 1..40 = Richtung in 9-Grad-Schritten, +41 = Aktion */
const enc = (x, y, a) => (H(x, y) < .3 ? 0 : 1 + ((Math.round(Math.atan2(y, x) / TAU * 40) + 40) % 40)) + (a ? 41 : 0);
const DIR = [...Array(82)].map((_, k) => { const d = k % 41, w = (d - 1) / 40 * TAU; return d ? [Math.cos(w), Math.sin(w), k > 40] : [0, 0, k > 40]; });

function rnd(st) { // Zufall liegt im Spielstand, damit alle Geräte gleich rechnen
  let z = st.r = (st.r + 0x9E3779B9) | 0;
  z = Math.imul(z ^ z >>> 16, 0x21f0aaad); z = Math.imul(z ^ z >>> 15, 0x735a2d97);
  return ((z ^ z >>> 15) >>> 0) / 4294967296;
}
const MODS = {
  fast: ['Turbo', 'Alles läuft doppelt so schnell!', () => true],
  giant: ['Riesenmonster', 'Alle sind riesig!', G => !G.jump && !G.side],
  slip: ['Schmierseife', 'Der Boden ist spiegelglatt!', G => !G.side && !G.snake && !G.fix],
  moon: ['Mondluft', 'Sprünge dauern viel länger!', G => G.jump || G.side],
  power: ['Dauerfeuer', 'Der Aktionsknopf lädt dreimal so schnell!', G => !G.side && !G.jump && !G.fix],
  fog: ['Stromausfall', 'Du siehst nur deine Umgebung!', G => !G.two && !G.fix]
};
/* Umgebung einer Runde: grp = Gruppe je Spieler, auth = dieses Gerät entscheidet */
const makeC = (gid, grp, auth, mod = '', boss = -1) => ({ gid, G: GAMES[gid], n: grp.length, grp, auth, mod, boss, mem: [], lvl: 1, sz: mod === 'giant' ? 1.45 : 1 });
const foe = (C, i, j) => C.grp[i] !== C.grp[j];
const rad = (C, i) => 24 * C.sz * (C.boss === i ? 1.4 : 1);
const mass = (C, i) => C.boss === i ? BOSS.schubs[C.n - 1] : 1;

function newState(C, seed) {
  const st = { t: -180, r: seed | 0, h0: 0, ht: 1, ot: 0, ov: 0, pz: 0, en: 0, ev: [], p: [] };
  heat(st, C); return st;
}
function heat(st, C) {
  const old = st.p, a0 = rnd(st) * TAU;
  st.p = C.grp.map((_, i) => { const a = a0 + i / C.n * TAU, r = C.G.sr || 170; return { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, f: a + Math.PI, i: old[i] ? old[i].i : 0, pa: 1, cd: 0, d: 0, z: 0, out: 0, w: old[i] ? old[i].w : 0, s: 0 }; });
  st.h0 = Math.max(0, st.t); st.end = st.h0 + C.G.time * 60 * (C.mod === 'fast' ? 2 : 1);
  C.G.init(st, C);
}
/* Ereignisse (Ton, Funken) entstehen nur beim Gastgeber und reisen im Spielstand mit */
function emit(st, C, k, x, y, i = -1) { if (C.auth) st.ev.push([++st.en, st.t, k, Math.round(x), Math.round(y), i]); }
function step(st, C) { one(st, C); if (C.mod === 'fast' && st.t > 0 && !st.ov) one(st, C); }
function one(st, C) {
  st.t++;
  if (C.auth && st.ev.length && (st.ev[0][1] < st.t - 40 || st.ev.length > 9)) st.ev = st.ev.filter(e => e[1] >= st.t - 40).slice(-9);
  if (st.t <= 0 || st.ov) return;
  if (st.pz > 0) { if (--st.pz === 0 && C.auth) { st.ht++; heat(st, C); emit(st, C, 'heat', 0, 0, st.ht); } return; }
  for (const p of st.p) if (p.cd > 0) p.cd = Math.max(0, p.cd - (C.mod === 'power' ? 3 : 1));
  C.G.step(st, C, st.t - st.h0);
  for (const p of st.p) p.pa = p.i > 40 ? 1 : 0;
  if (!C.auth) return;
  if (C.G.surv) {
    const left = new Set(); st.p.forEach((p, i) => p.out || left.add(C.grp[i]));
    if (left.size < 2 || st.t >= st.end) heatOver(st, C);
  } else if (st.t >= st.end) {
    const m = groupVals(st, C), top = Math.max(...m.values());
    if (!st.ot && [...m.values()].filter(v => v === top).length > 1) { st.ot = 1; st.end += 600; emit(st, C, 'ot', 0, 0); }
    else gameOver(st, C);
  }
}
function gameOver(st, C) { st.ov = st.t; emit(st, C, 'end', 0, 0); }
/* Überlebensspiele: Je besiegter Gruppe ein Punkt. War es schnell vorbei, folgt ein weiterer Durchgang. */
function heatOver(st, C) {
  const m = groupVals(st, C, 1), v = [...m.values()];
  st.p.forEach((p, i) => p.w += p.wa = v.filter(x => x < m.get(C.grp[i])).length); // wa: Punkte aus diesem Durchgang, für den Zwischenstand
  if (st.t - st.ht * 110 < 1690 && st.ht < 5 && !C.G.once) st.pz = C.mod === 'fast' ? 380 : 190; else gameOver(st, C);
}
function groupVals(st, C, thisHeat) {
  const m = new Map();
  st.p.forEach((p, i) => {
    const v = C.G.surv ? (thisHeat ? (p.out || 1e6) : p.w) : C.G.val(p, st, C.grp[i]), g = C.grp[i];
    m.set(g, m.has(g) ? (C.G.sum ? m.get(g) + v : Math.max(m.get(g), v)) : v);
  });
  return m;
}
function ranks(st, C) { const m = groupVals(st, C), v = [...m.values()]; return C.grp.map(g => 1 + v.filter(x => x > m.get(g)).length); }
function kill(st, C, i) { const p = st.p[i]; if (C.auth && !p.out) { p.out = st.t; emit(st, C, 'out', p.x, p.y, i); } }

/* ---- Bewegung ---- */
function walk(p, C, acc = 800, fr = 3.4) {
  const [x, y] = DIR[p.i]; if (C.mod === 'slip') { acc *= .4; fr *= .28; }
  p.vx += x * acc * DT; p.vy += y * acc * DT;
  const k = Math.exp(-fr * DT); p.vx *= k; p.vy *= k; p.x += p.vx * DT; p.y += p.vy * DT;
  if (x || y) p.f = Math.atan2(y, x);
}
const press = p => p.i > 40 && !p.pa && p.cd <= 0;
function dash(st, C, i, pow, cd) {
  const p = st.p[i]; if (p.d > 0) p.d--;
  if (press(p)) { p.vx += Math.cos(p.f) * pow; p.vy += Math.sin(p.f) * pow; p.d = 15; p.cd = cd; emit(st, C, 'dash', p.x, p.y, i); }
}
function hop(st, C, i, cd) {
  const p = st.p[i]; if (p.z > 0) p.z--;
  if (press(p)) { p.z = C.mod === 'moon' ? 58 : 34; p.cd = p.z + cd; emit(st, C, 'jump', p.x, p.y, i); }
}
function bump(st, C, extra, hit) { // alle Figuren stoßen sich voneinander ab
  for (let i = 0; i < C.n; i++) for (let j = i + 1; j < C.n; j++) {
    const a = st.p[i], b = st.p[j]; if (a.out || b.out || a.z || b.z) continue;
    let dx = b.x - a.x, dy = b.y - a.y, d = H(dx, dy); const R = rad(C, i) + rad(C, j); if (d >= R) continue;
    if (d < .1) { dx = 1; dy = 0; d = 1; } dx /= d; dy /= d;
    const ma = mass(C, i), mb = mass(C, j), s = ma + mb, o = R - d;
    a.x -= dx * o * mb / s; a.y -= dy * o * mb / s; b.x += dx * o * ma / s; b.y += dy * o * ma / s;
    const v = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
    if (v > 0) {
      const q = v * 1.8 / s, ea = b.d > 0 ? extra / ma : 0, eb = a.d > 0 ? extra / mb : 0;
      a.vx -= dx * (q * mb + ea); a.vy -= dy * (q * mb + ea); b.vx += dx * (q * ma + eb); b.vy += dy * (q * ma + eb);
      if (ea) b.d = 0; if (eb) a.d = 0;
      if (v + ea + eb > 160) emit(st, C, ea || eb ? 'bam' : 'hit', (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    if (hit) hit(i, j);
  }
}
/* Runder Rand und runde Hindernisse [x, y, r]. Liefert die Normale bei Berührung. */
function solid(o, r, R, posts) {
  let n = null; const d = H(o.x, o.y);
  if (d > R - r) { n = [-o.x / d, -o.y / d]; o.x = -n[0] * (R - r); o.y = -n[1] * (R - r); }
  for (const [x, y, q] of posts || []) { const dx = o.x - x, dy = o.y - y, e = H(dx, dy) || 1; if (e < r + q) { n = [dx / e, dy / e]; o.x = x + n[0] * (r + q); o.y = y + n[1] * (r + q); } }
  return n;
}
function stay(p, r, R, posts) { const n = solid(p, r, R, posts); if (n) { const v = p.vx * n[0] + p.vy * n[1]; if (v < 0) { p.vx -= n[0] * v; p.vy -= n[1] * v; } } }
const posts = (n, r, q, off = 0) => [...Array(n)].map((_, k) => [Math.cos(off + k / n * TAU) * r, Math.sin(off + k / n * TAU) * r, q]);

/* ---- Hilfen für Computergegner ---- */
const to = (p, x, y) => { const d = H(x - p.x, y - p.y) || 1; return [(x - p.x) / d, (y - p.y) / d]; };
function near(st, C, i, ok = () => true) {
  let b = -1, bd = 1e9; st.p.forEach((q, j) => { if (j === i || q.out || !foe(C, i, j) || !ok(q, j)) return; const d = H(q.x - st.p[i].x, q.y - st.p[i].y) + Math.random() * 40; if (d < bd) { bd = d; b = j; } }); return [b, bd];
}
function around(p, v, list) { // weicht Hindernissen auf dem Weg seitlich aus
  for (const [x, y, q] of list || []) { const dx = x - p.x, dy = y - p.y, d = H(dx, dy); if (d < q + 62 && dx * v[0] + dy * v[1] > 0) { const s = dx * v[1] - dy * v[0] > 0 ? 1 : -1; return [v[0] * .3 - dy / d * s, v[1] * .3 + dx / d * s]; } } return v;
}
function flee(p, q, R) { const d = H(p.x, p.y), v = to(q, p.x, p.y); if (d > R * .6) { const s = p.x * v[1] - p.y * v[0] > 0 ? 1 : -1, k = (d - R * .6) / (R * .4); return [v[0] * (1 - k) - p.y / d * s * k - p.x / d * k * .5, v[1] * (1 - k) + p.x / d * s * k - p.y / d * k * .5]; } return v; }
const LEVELS = ['Leicht', 'Mittel', 'Schwer'];
function botInput(st, C, i) { // C.lvl: 0 leicht (träge, ungenau, vergisst Aktionen), 1 mittel, 2 schwer (reagiert schnell)
  const L = C.lvls ? C.lvls[i] : C.lvl, m = C.mem[i] || (C.mem[i] = { t: -999, o: [0, 0, 0] });
  if (st.t >= m.t || st.t < m.b) {
    m.b = st.t; m.t = st.t + (C.G.quick ? [5, 3, 2][L] : [12, 5, 2][L] + Math.random() * [14, 7, 3][L]); m.o = st.t < 0 || st.p[i].out ? [0, 0, 0] : C.G.bot(st, i, C, m, st.t - st.h0);
    if (!L) { if (Math.random() < .3) m.e = (Math.random() - .5) * 1.3; const c = Math.cos(m.e || 0), s = Math.sin(m.e || 0), [x, y, a] = m.o; m.o = [x * c - y * s, x * s + y * c, a && (C.gid === 'eisstock' || C.gid === 'backe' || Math.random() < (C.G.jump || C.G.side ? .8 : .55))]; }
  }
  return enc(m.o[0], m.o[1], m.o[2] && (C.G.hold || st.t < m.b + 3));
}

/* ==== 1 Schubskreis ==== */
GAMES.schubs = {
  name: 'Schubskreis', act: 'Rempeln', time: 60, surv: 1, col: '#e4572e', cdm: 70,
  goal: 'Rempelt euch gegenseitig vom Podest! Es schrumpft. Wer als Letztes oben steht, gewinnt.',
  init(st) { st.R = 275; },
  step(st, C, T) {
    st.R = Math.max(0, 275 - T * (C.mod === 'fast' ? .055 : .11));
    st.p.forEach((p, i) => { if (p.out) { p.x += p.vx * DT; p.y += p.vy * DT; return; } dash(st, C, i, 420, 70); walk(p, C, 720, 2.6); });
    bump(st, C, 240);
    st.p.forEach((p, i) => { if (!p.out && H(p.x, p.y) > st.R + 6) kill(st, C, i); });
  },
  bot(st, i, C) {
    const p = st.p[i], d = H(p.x, p.y), out = (p.x * p.vx + p.y * p.vy) / (d || 1);
    if (d + out * .35 > st.R - 45) { const v = to(p, 0, 0); return [v[0], v[1], out > 230 && Math.cos(p.f) * v[0] + Math.sin(p.f) * v[1] > .8]; }
    const [j, e] = near(st, C, i); if (j < 0) return [0, 0, 0]; const q = st.p[j], v = to(p, q.x - q.x * .1, q.y - q.y * .1);
    return [v[0], v[1], e < 135 && Math.random() < .45 && d < st.R * .75];
  }
};
/* ==== 2 Blechbüchsen: b = Schüsse [x,y,vx,vy,Besitzer,Abpraller,Restzeit] ==== */
GAMES.panzer = {
  name: 'Blechbüchsen', act: 'Feuer', time: 60, surv: 1, hold: 1, col: '#5b8c3a', cdm: 44, sr: 215, posts: posts(5, 125, 27, .3),
  goal: 'Schieß die anderen Panzer ab! Jeder hält 3 Treffer aus. Schüsse prallen einmal ab.',
  init(st, C) { st.b = []; st.p.forEach((p, i) => { p.l = C.boss === i ? BOSS.panzer[C.n - 1] : 3; p.hv = 0; }); },
  step(st, C) {
    st.p.forEach((p, i) => {
      if (p.out) return; if (p.hv > 0) p.hv--;
      walk(p, C, 620, 4.4); stay(p, rad(C, i), 290, this.posts);
      if (p.i > 40 && p.cd <= 0) { p.cd = 44; const c = Math.cos(p.f), s = Math.sin(p.f), r = rad(C, i) + 6; st.b.push([p.x + c * r, p.y + s * r, c * 330, s * 330, i, 0, 130]); emit(st, C, 'shot', p.x + c * r, p.y + s * r, i); }
    });
    bump(st, C, 0);
    st.b = st.b.filter(b => {
      b[0] += b[2] * DT; b[1] += b[3] * DT; if (--b[6] <= 0) return false;
      const o = { x: b[0], y: b[1] }, n = solid(o, 6, 290, this.posts);
      if (n) { if (b[5]++) return false; const v = b[2] * n[0] + b[3] * n[1]; b[0] = o.x; b[1] = o.y; b[2] -= 2 * v * n[0]; b[3] -= 2 * v * n[1]; }
      for (let j = 0; j < C.n; j++) {
        const q = st.p[j]; if (q.out || q.hv || !(foe(C, b[4], j) || (j === b[4] && b[5])) || H(q.x - b[0], q.y - b[1]) > rad(C, j) + 6) continue;
        q.vx += b[2] * .6 / mass(C, j); q.vy += b[3] * .6 / mass(C, j);
        if (C.auth) { q.l--; q.hv = 60; emit(st, C, 'boom', q.x, q.y, j); if (q.l <= 0) kill(st, C, j); }
        return false;
      }
      return true;
    });
  },
  show: p => p.l + ' ♥',
  bot(st, i, C, m) {
    const p = st.p[i]; for (const b of st.b) { if (b[4] === i && !b[5]) continue; const dx = p.x - b[0], dy = p.y - b[1], d = H(dx, dy), k = (dx * b[2] + dy * b[3]) / (d * 330); if (d < 130 && k > .9) { const s = m.s = m.s || 1; return [-b[3] / 330 * s, b[2] / 330 * s, 0]; } }
    const [j, d] = near(st, C, i); if (j < 0) return [0, 0, 0]; const q = st.p[j], v = to(p, q.x + q.vx * d / 420, q.y + q.vy * d / 420);
    const blk = this.posts.some(([x, y, r]) => { const t = clamp((x - p.x) * v[0] + (y - p.y) * v[1], 0, d); return H(p.x + v[0] * t - x, p.y + v[1] * t - y) < r + 6; });
    if (Math.random() < .06) m.s = -(m.s || 1);
    if (blk) { const w = around(p, v, this.posts); return [w[0], w[1], 0]; }
    if (p.cd > 12) return d < 170 ? [-v[1] * (m.s || 1) - v[0] * .3, v[0] * (m.s || 1) - v[1] * .3, 0] : [v[0] - v[1] * .8 * (m.s || 1), v[1] + v[0] * .8 * (m.s || 1), 0];
    const e = (Math.random() - .5) * .55; return [v[0] - v[1] * e, v[1] + v[0] * e, 1];
  }
};
/* ==== 3 Talerturm: Seitenansicht, c = Taler [x,y] ==== */
const LEDGE = [[-300, 300, 270], [-245, -85, 165], [85, 245, 165], [-90, 90, 65], [-290, -140, -30], [140, 290, -30], [-80, 80, -130]];
GAMES.taler = {
  name: 'Talerturm', act: 'Springen', time: 45, sum: 1, side: 1, col: '#1e88d2', cdm: 0,
  goal: 'Sammle Taler! Spring anderen auf den Kopf und klau ihnen 2. Wer links rausläuft, kommt rechts wieder rein.',
  init(st, C) { st.c = []; st.p.forEach((p, i) => { p.x = -240 + 480 * i / Math.max(1, C.n - 1); p.y = 240; p.j = 0; p.g = 1; p.hv = 0; p.f = p.x < 0 ? 0 : Math.PI; }); for (let k = 0; k < 6; k++) this.coin(st); },
  coin(st) { const l = LEDGE[rnd(st) * 7 | 0]; st.c.push([Math.round(l[0] + 25 + rnd(st) * (l[1] - l[0] - 50)), l[2] - 28 - (rnd(st) < .3 ? 55 : 0)]); },
  step(st, C, T) {
    const gr = C.mod === 'moon' ? 560 : 1500;
    st.p.forEach((p, i) => {
      const [x, y] = DIR[p.i]; if (p.hv > 0) p.hv--;
      p.vx += (x * 240 - p.vx) * .2; if (Math.abs(x) > .3) p.f = x > 0 ? 0 : Math.PI;
      if (p.i > 40 && !p.pa && p.j < 2) { p.vy = p.j ? -520 : -610; if (C.mod === 'moon') p.vy *= .75; p.j++; p.g = 0; emit(st, C, 'jump', p.x, p.y + 20, i); }
      const oy = p.y; p.vy = Math.min(p.vy + gr * DT, 700); p.x += p.vx * DT; p.y += p.vy * DT; const was = p.g; p.g = 0;
      if (p.x > 312) p.x -= 624; if (p.x < -312) p.x += 624;
      if (p.vy >= 0) for (const l of LEDGE) if (p.x > l[0] - 12 && p.x < l[1] + 12 && oy + 22 <= l[2] + 1 && p.y + 22 >= l[2] && !(y > .7 && l[2] < 270)) { p.y = l[2] - 22; p.vy = 0; p.g = 1; p.j = 0; }
      if (was && !p.g && !p.j) p.j = 1;
      if (p.y < -290) { p.y = -290; p.vy = Math.max(0, p.vy); }
      if (C.auth) st.c = st.c.filter(c => { if (H(c[0] - p.x, c[1] - p.y) > 36) return true; p.s++; emit(st, C, 'coin', c[0], c[1], i); return false; });
    });
    st.p.forEach((p, i) => st.p.forEach((q, j) => {
      if (i === j || !foe(C, i, j) || q.hv || p.vy < 60 || Math.abs(p.x - q.x) > 34 || q.y - p.y < 14 || q.y - p.y > 46) return;
      p.vy = -480; p.j = 1; q.hv = 70; q.vy = 200; if (C.auth) { const k = Math.min(2, q.s); q.s -= k; p.s += k; emit(st, C, 'bam', q.x, q.y - 18, i); }
    }));
    if (C.auth && st.c.length < 7 && T % 32 === 0) this.coin(st);
  },
  val: p => p.s, show: p => p.s,
  bot(st, i, C, m) {
    const p = st.p[i]; let b = null, bd = 1e9; for (const c of st.c) { let dx = c[0] - p.x; if (dx > 312) dx -= 624; if (dx < -312) dx += 624; const dy = c[1] - p.y, d = Math.abs(dx) + (dy < -20 ? -dy * 1.6 : Math.abs(dy)) + ((c[0] * 7 + i * 131) % 90); if (d < bd) { bd = d; b = [dx, dy]; } }
    if (!b) return [Math.sin(st.t / 60 + i), 0, 0]; const [dx, dy] = b; let x = Math.abs(dx) > 12 ? Math.sign(dx) : 0;
    if (dy < -45 && p.g && Math.random() < .7) return [x, 0, 1]; if (dy < -30 && p.vy > -60 && p.j < 2 && !p.g) return [x, 0, 1];
    if (dy > 60 && p.g && Math.abs(dx) < 90) return [x * .4, 1, 0]; return [x, 0, 0];
  }
};
/* ==== 4 Leuchtschlangen: q[i] = Schwanz als flache Punktliste, neueste hinten ==== */
GAMES.schlange = {
  name: 'Leuchtschlangen', act: 'Hüpfen', time: 50, surv: 1, jump: 1, snake: 1, quick: 1, col: '#202a6b', cdm: 210, sr: 180,
  goal: 'Du bewegst dich immer weiter und ziehst einen Leuchtschwanz. Wer einen Schwanz oder den Rand berührt, ist raus!',
  init(st) { st.R = 288; st.q = st.p.map(() => []); st.p.forEach(p => { p.f += Math.PI / 2; }); },
  step(st, C, T) {
    st.R = 288 - Math.max(0, T - 600) * .06; const max = Math.min(64, 14 + (T / 26 | 0)) * 2;
    st.p.forEach((p, i) => {
      if (p.out) { if (T % 2) st.q[i].splice(0, 4); return; }
      hop(st, C, i, 180); const [x, y] = DIR[p.i]; if (x || y) p.f += clamp(turn(Math.atan2(y, x), p.f), -.068, .068);
      p.vx = Math.cos(p.f) * 155; p.vy = Math.sin(p.f) * 155; p.x += p.vx * DT; p.y += p.vy * DT;
      const q = st.q[i], L = q.length; if (!L || H(p.x - q[L - 2], p.y - q[L - 1]) >= 13) { q.push(Math.round(p.x), Math.round(p.y)); while (q.length > max) q.splice(0, 2); }
    });
    if (C.auth) st.p.forEach((p, i) => { if (!p.out && (H(p.x, p.y) > st.R - 10 || (!p.z && this.hit(st, p.x, p.y, i, 14)))) kill(st, C, i); });
  },
  hit(st, x, y, i, r) { return st.q.some((q, j) => { if (st.p[j].out) return false; for (let k = 0, e = q.length - (j === i ? 10 : 0); k < e; k += 2) if (Math.abs(q[k] - x) < r && Math.abs(q[k + 1] - y) < r && H(q[k] - x, q[k + 1] - y) < r) return true; return false; }); },
  pack: st => ({ ...st, q: st.q.map(q => { let s = ''; for (const v of q) { const k = v + 1024; s += A64[k >> 6] + A64[k & 63]; } return s; }) }),
  unpack: st => { st.q = st.q.map(s => { const o = []; for (let k = 0; k < s.length; k += 2) o.push(A64.indexOf(s[k]) * 64 + A64.indexOf(s[k + 1]) - 1024); return o; }); return st; },
  bot(st, i) {
    const p = st.p[i]; let best = -1, bf = p.f; for (const a of [0, .5, -.5, 1, -1, 1.7, -1.7]) { let d = 0; for (; d < 170; d += 13) { const f = p.f + a * Math.min(1, (d + 8) / 40), x = p.x + Math.cos(f) * (d + 14), y = p.y + Math.sin(f) * (d + 14); if (H(x, y) > st.R - 22 || this.hit(st, x, y, i, 21)) break; } const v = d - Math.abs(a) * 9 + Math.random() * 12 - H(p.x + Math.cos(p.f + a) * 80, p.y + Math.sin(p.f + a) * 80) * .08; if (v > best || best < 0) { best = v; bf = p.f + a; this.free = d; } }
    return [Math.cos(bf), Math.sin(bf), best < 26 && H(p.x, p.y) < st.R - 60];
  }
};
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/* ==== 5 Heiße Kartoffel: h = wer sie hat, u = Restzeit ==== */
GAMES.kartoffel = {
  name: 'Heiße Kartoffel', act: 'Spurt', time: 100, surv: 1, once: 1, col: '#a63a50', cdm: 130, posts: posts(4, 130, 24, .8), sr: 215,
  goal: 'Wer die Kartoffel hat, muss sie durch Berühren loswerden, bevor sie platzt! Jeder hat 2 Herzen.',
  init(st, C) { st.p.forEach(p => p.l = 2); st.k = 0; this.give(st, C); },
  give(st) { const a = st.p.map((p, i) => i).filter(i => !st.p[i].out); st.h = a[rnd(st) * a.length | 0]; st.u = 330 + rnd(st) * 240 | 0; st.k = 40; },
  step(st, C) {
    st.p.forEach((p, i) => { if (p.out) return; dash(st, C, i, 360, 130); walk(p, C, st.h === i ? 900 : 800, 3.5); stay(p, rad(C, i), 290, this.posts); });
    if (st.k > 0) st.k--;
    bump(st, C, 60, (i, j) => { if (st.k) return; const o = st.h === i ? j : st.h === j ? i : -1; if (o < 0 || !foe(C, i, j)) return; st.h = o; st.k = 28; emit(st, C, 'pass', st.p[o].x, st.p[o].y, o); });
    st.u--; if (C.auth && st.u <= 0) { const p = st.p[st.h]; p.l--; emit(st, C, 'boom', p.x, p.y, st.h); if (p.l <= 0) kill(st, C, st.h); if (st.p.some(p => !p.out)) this.give(st, C); }
  },
  show: p => p.l + ' ♥',
  bot(st, i, C) {
    const p = st.p[i]; if (st.h === i) { const [j, d] = near(st, C, i); if (j < 0) return [0, 0, 0]; const q = st.p[j], v = around(p, to(p, q.x + q.vx * .2, q.y + q.vy * .2), this.posts); return [v[0], v[1], d < 150 && Math.random() < .3]; }
    const q = st.p[st.h], d = H(q.x - p.x, q.y - p.y); if (d > 260 || !foe(C, i, st.h)) return Math.random() < .5 ? [0, 0, 0] : [...to(p, 0, 0), 0];
    const v = around(p, flee(p, q, 290), this.posts); return [v[0], v[1], d < 90 && Math.random() < .4];
  }
};
/* ==== 6 Kleckerei: g = Raster 28x28, -1 leer, -2 außerhalb ==== */
const PN = 28, PC = 20;
GAMES.farbe = {
  name: 'Kleckerei', act: 'Farbbombe', time: 40, sum: 1, col: '#6d6f8e', cdm: 240,
  goal: 'Male den Boden in deiner Farbe an! Wer am Ende am meisten Fläche hat, gewinnt.',
  init(st) { st.g = [...Array(PN * PN)].map((_, k) => H((k % PN + .5) * PC - 280, ((k / PN | 0) + .5) * PC - 280) < 278 ? -1 : -2); },
  dab(st, x, y, r, i) { const q = r / PC, cx = (x + 280) / PC - .5, cy = (y + 280) / PC - .5; for (let b = Math.max(0, Math.ceil(cy - q)); b <= Math.min(PN - 1, cy + q); b++) for (let a = Math.max(0, Math.ceil(cx - q)); a <= Math.min(PN - 1, cx + q); a++) if (st.g[b * PN + a] !== -2 && H(a - cx, b - cy) <= q) st.g[b * PN + a] = i; },
  step(st, C) {
    st.p.forEach((p, i) => {
      walk(p, C, 760, 3.4); stay(p, rad(C, i), 284); this.dab(st, p.x, p.y, 23 * C.sz * (C.boss === i ? BOSS.farbe[C.n - 1] : 1), i);
      if (press(p)) { p.cd = 240; const R = C.boss === i ? 75 * BOSS.farbe[C.n - 1] : 78; this.dab(st, p.x, p.y, R, i); emit(st, C, 'splat', p.x, p.y, i); st.p.forEach((q, j) => { const d = H(q.x - p.x, q.y - p.y); if (foe(C, i, j) && d < R + 30) { const v = to(p, q.x, q.y); q.vx += v[0] * 420 / mass(C, j); q.vy += v[1] * 420 / mass(C, j); } }); }
    });
    bump(st, C, 0); const n = st.p.map(() => 0); for (const v of st.g) if (v >= 0) n[v]++; st.p.forEach((p, i) => p.s = n[i]);
  },
  val: p => p.s, show: p => Math.round(p.s / 6.07) + ' %',
  pack: st => ({ ...st, g: st.g.map(v => v === -2 ? 'x' : v < 0 ? '.' : v).join('') }),
  unpack: st => { st.g = [...st.g].map(c => c === 'x' ? -2 : c === '.' ? -1 : +c); return st; },
  bot(st, i, C, m) {
    const p = st.p[i]; if (!m.w || H(m.w[0] - p.x, m.w[1] - p.y) < 34 || Math.random() < .05) { let b = -1e9; for (let k = 0; k < 14; k++) { const c = Math.random() * PN * PN | 0, v = st.g[c]; if (v === -2) continue; const x = (c % PN + .5) * PC - 280, y = ((c / PN | 0) + .5) * PC - 280, w = (v < 0 ? 80 : !foe(C, i, v) ? -160 : 110) - H(x - p.x, y - p.y) * .6; if (w > b) { b = w; m.w = [x, y]; } } }
    return m.w ? [...to(p, ...m.w), Math.random() < .12] : [0, 0, 0];
  }
};
/* ==== 7 Dünnes Eis: e[k] = 0 heil, 1..45 bricht, 46 weg ==== */
const ICE = []; for (let r = -4; r <= 4; r++) for (let c = -5; c <= 5; c++) { const x = (c + (r & 1) / 2) * 62, y = r * 54; if (H(x, y) < 262) ICE.push([x, y]); }
GAMES.eis = {
  name: 'Dünnes Eis', act: 'Springen', time: 60, surv: 1, jump: 1, quick: 1, col: '#1c5f94', cdm: 70, sr: 150,
  goal: 'Jede Scholle bricht, kurz nachdem du sie betreten hast. Bleib in Bewegung und fall nicht ins Wasser!',
  init(st) { st.e = ICE.map(() => 0); },
  at(x, y) { let b = -1, bd = 40; ICE.forEach((c, k) => { const d = H(c[0] - x, c[1] - y); if (d < bd) { bd = d; b = k; } }); return b; },
  step(st, C, T) {
    if (C.auth && T > 500 && T % 26 === 0) { const k = rnd(st) * ICE.length | 0; if (!st.e[k]) st.e[k] = 1; }
    if (T % 2) st.e.forEach((v, k) => { if (v > 0 && v < 46) st.e[k]++; });
    st.p.forEach((p, i) => { if (p.out) return; hop(st, C, i, 36); walk(p, C, 700, 3.8); if (p.z) return; const k = this.at(p.x, p.y); if (k < 0 || st.e[k] >= 46) kill(st, C, i); else if (!st.e[k]) st.e[k] = 1; });
    bump(st, C, 0);
  },
  pack: st => ({ ...st, e: st.e.map(v => A64[v]).join('') }), unpack: st => { st.e = [...st.e].map(c => A64.indexOf(c)); return st; },
  bot(st, i, C) {
    const p = st.p[i]; let b = -1e9, v = [0, 0], land = 0; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, c = Math.cos(a), s = Math.sin(a); let w = Math.random() * 14; for (const d of [32, 60, 95, 135]) { const e = this.at(p.x + c * d, p.y + s * d), o = e >= 0 && st.e[e] < (d < 50 ? 26 : 12); w += o ? (d < 50 ? 60 : 30) : d < 50 ? -70 : -14; } w -= H(p.x + c * 90, p.y + s * 90) * .1; w += (p.vx * c + p.vy * s) * .06; if (w > b) { b = w; v = [c, s]; const e = this.at(p.x + c * 32, p.y + s * 32); land = e < 0 || st.e[e] > 32; } }
    const h = this.at(p.x, p.y); return [v[0], v[1], land && (h < 0 || st.e[h] > 24)];
  }
};
/* ==== 8 Krönchen: h = Träger oder -1, k = Schutzzeit ==== */
GAMES.krone = {
  name: 'Krönchen', act: 'Spurt', time: 45, sum: 1, col: '#b9770e', cdm: 110, posts: posts(3, 140, 32, .5), sr: 225,
  goal: 'Schnapp dir die Krone und behalte sie so lange wie möglich! Berühre den Träger, um sie zu klauen.',
  init(st) { st.h = -1; st.k = 0; },
  step(st, C) {
    st.p.forEach((p, i) => { dash(st, C, i, 370, 110); walk(p, C, st.h === i ? 700 : 800, 3.5); stay(p, rad(C, i), 290, this.posts); if (st.h < 0 && H(p.x, p.y) < 40) { st.h = i; st.k = 40; emit(st, C, 'crown', p.x, p.y, i); } });
    if (st.k > 0) st.k--;
    bump(st, C, 120, (i, j) => { const o = st.h === i ? j : st.h === j ? i : -1; if (st.k || o < 0 || !foe(C, i, j)) return; st.h = o; st.k = 40; emit(st, C, 'crown', st.p[o].x, st.p[o].y, o); });
    if (st.h >= 0) st.p[st.h].s++;
  },
  val: p => p.s, show: p => Math.floor(p.s / 60) + ' s',
  bot(st, i, C) {
    const p = st.p[i]; if (st.h < 0) return [...around(p, to(p, 0, 0), this.posts), Math.random() < .2];
    if (!foe(C, i, st.h)) { const [j, d] = near(st, C, i); if (st.h !== i) return j < 0 ? [0, 0, 0] : [...to(p, st.p[j].x, st.p[j].y), d < 100]; return [...around(p, flee(p, st.p[j], 290), this.posts), d < 95 && Math.random() < .5]; }
    const q = st.p[st.h], d = H(q.x - p.x, q.y - p.y); return [...around(p, to(p, q.x + q.vx * .25, q.y + q.vy * .25), this.posts), d < 130 && Math.random() < .3];
  }
};
/* ==== 9 Schneeballschlacht: b = Bälle [x,y,vx,vy,Besitzer,Restzeit] ==== */
GAMES.schnee = {
  name: 'Schneegestöber', act: 'Werfen', time: 45, sum: 1, hold: 1, col: '#4f7fb0', cdm: 32, posts: posts(6, 150, 25, .2), sr: 230,
  goal: 'Wirf Schneebälle! Jeder Treffer zählt 1 Punkt. Getroffene frieren kurz ein.',
  init(st) { st.b = []; st.p.forEach(p => { p.fz = 0; p.hv = 0; }); },
  step(st, C) {
    st.p.forEach((p, i) => {
      if (p.hv > 0) p.hv--; if (p.fz > 0) { p.fz--; p.vx *= .92; p.vy *= .92; p.x += p.vx * DT; p.y += p.vy * DT; } else {
        walk(p, C, 760, 3.8); if (p.i > 40 && p.cd <= 0) { p.cd = C.boss === i ? 14 : 32; const c = Math.cos(p.f), s = Math.sin(p.f); st.b.push([p.x + c * 20, p.y + s * 20, c * 400, s * 400, i, 62]); emit(st, C, 'throw', p.x, p.y, i); }
      } stay(p, rad(C, i), 290, this.posts);
    });
    bump(st, C, 0);
    st.b = st.b.filter(b => {
      b[0] += b[2] * DT; b[1] += b[3] * DT; if (--b[5] <= 0) return false; if (solid({ x: b[0], y: b[1] }, 7, 290, this.posts)) { emit(st, C, 'puff', b[0], b[1]); return false; }
      for (let j = 0; j < C.n; j++) { const q = st.p[j]; if (!foe(C, b[4], j) || q.hv || H(q.x - b[0], q.y - b[1]) > rad(C, j) + 8) continue; q.vx = b[2] * .5; q.vy = b[3] * .5; q.fz = C.boss === j ? 14 : 42; q.hv = C.boss === j ? BOSS.schnee[C.n - 1] : 95; if (C.auth) { st.p[b[4]].s++; emit(st, C, 'puff', q.x, q.y, b[4]); } return false; } return true;
    });
  },
  val: p => p.s, show: p => p.s,
  bot(st, i, C, m) {
    const p = st.p[i], [j, d] = near(st, C, i, q => q.hv < 25); if (Math.random() < .05) m.s = -(m.s || 1); const s = m.s || 1; if (j < 0) return [...around(p, [-p.y / 300 * s, p.x / 300 * s], this.posts), 0];
    const q = st.p[j], v = to(p, q.x + q.vx * d / 420, q.y + q.vy * d / 420), e = (Math.random() - .5) * .35; if (p.cd < 8 && d < 330) return [v[0] - v[1] * e, v[1] + v[0] * e, 1];
    const w = d > 200 ? [v[0] - v[1] * s * .6, v[1] + v[0] * s * .6] : [-v[1] * s - v[0] * .4, v[0] * s - v[1] * .4]; return [...around(p, w, this.posts), 0];
  }
};
/* ==== 10 Bolzplatz: b = Ball [x,y,vx,vy], sc = Tore, fz = Anstoßpause ==== */
const FX2 = 292, FY2 = 205;
GAMES.fussball = {
  name: 'Bolzplatz', act: 'Schießen', time: 60, two: 1, col: '#2c7a3f', cdm: 45,
  goal: 'Zwei Teams, ein Ball: Schießt mehr Tore als die anderen! Fehlt jemand, hilft ein Computer aus.',
  init(st, C) { st.sc = [0, 0]; this.kick(st, C); st.fz = 0; },
  kick(st, C) { st.b = [0, 0, 0, 0]; const k = [0, 0]; st.p.forEach((p, i) => { const g = C.grp[i], n = C.grp.filter(x => x === g).length; p.x = (g ? 1 : -1) * 150; p.y = (k[g]++ - (n - 1) / 2) * 110; p.vx = p.vy = 0; p.f = g ? Math.PI : 0; }); st.fz = 45; },
  gw: st => st.ot ? 120 : 82,
  step(st, C) {
    if (st.fz > 0) { st.fz--; return; } const b = st.b, gw = this.gw(st);
    st.p.forEach((p, i) => {
      if (p.d > 0) p.d--; walk(p, C, 780, 3.7); const r = rad(C, i); p.x = clamp(p.x, -FX2 + r, FX2 - r); p.y = clamp(p.y, -FY2 + r, FY2 - r);
      const dx = b[0] - p.x, dy = b[1] - p.y, d = H(dx, dy) || 1;
      if (press(p)) { p.cd = 45; if (d < r + 38) { const v = [Math.cos(p.f) * .75 + dx / d * .25, Math.sin(p.f) * .75 + dy / d * .25]; b[2] = v[0] * 700; b[3] = v[1] * 700; emit(st, C, 'kick', b[0], b[1], i); } else { p.vx += Math.cos(p.f) * 300; p.vy += Math.sin(p.f) * 300; p.d = 12; emit(st, C, 'dash', p.x, p.y, i); } }
      if (d < r + 14) { const nx = dx / d, ny = dy / d, v = (p.vx - b[2]) * nx + (p.vy - b[3]) * ny; b[0] = p.x + nx * (r + 14); b[1] = p.y + ny * (r + 14); if (v > 0) { b[2] += nx * v * 1.25; b[3] += ny * v * 1.25; } }
    });
    bump(st, C, 90); if (Math.abs(b[0]) > 215 && Math.abs(b[1]) > 120) { b[2] -= Math.sign(b[0]) * 9; b[3] -= Math.sign(b[1]) * 9; } b[0] += b[2] * DT; b[1] += b[3] * DT; b[2] *= .986; b[3] *= .986;
    if (Math.abs(b[1]) > FY2 - 14) { b[1] = Math.sign(b[1]) * (FY2 - 14); b[3] *= -.8; }
    if (Math.abs(b[0]) > FX2 - 14) { if (Math.abs(b[1]) < gw) { if (Math.abs(b[0]) > FX2 + 10) { if (C.auth) { const g = b[0] > 0 ? 0 : 1; st.sc[g]++; emit(st, C, 'goal', b[0], b[1], g); this.kick(st, C); if (st.ot) gameOver(st, C); } else { b[2] = b[3] = 0; } } } else { b[0] = Math.sign(b[0]) * (FX2 - 14); b[2] *= -.8; } }
  },
  val: (p, st, g) => st.sc[g],
  bot(st, i, C) {
    const p = st.p[i], b = st.b, g = C.grp[i], s = g ? -1 : 1, bx = b[0] + b[2] * .2, by = b[1] + b[3] * .2, mates = st.p.map((q, j) => j).filter(j => C.grp[j] === g), first = mates.sort((a, c) => H(st.p[a].x - bx, st.p[a].y - by) - H(st.p[c].x - bx, st.p[c].y - by))[0] === i;
    if (!first) return H(p.x + s * 190 - bx * .3, p.y - by * .5) < 20 ? [0, 0, 0] : [...to(p, -s * 190 + bx * .3, by * .5), 0];
    const a = to({ x: bx, y: by }, s * FX2, 0), tx = bx - a[0] * 34, ty = by - a[1] * 34, d = H(p.x - b[0], p.y - b[1]); if ((bx - p.x) * a[0] + (by - p.y) * a[1] > 6 && d < 62) return [a[0], a[1] + (Math.random() - .5) * .9, Math.random() < .8];
    const v = to(p, tx, ty); if ((p.x - bx) * s > 0 && d < 70) return [v[0], v[1] + (p.y > by ? 1 : -1), 0]; return [...v, 0];
  }
};
/* ==== 11 Laserkarussell: a = Winkel, n2 = Zahl der Strahlen ==== */
GAMES.laser = {
  name: 'Laserkarussell', act: 'Springen', time: 60, surv: 1, jump: 1, quick: 1, col: '#5a1f73', cdm: 42, sr: 180,
  goal: 'Spring rechtzeitig über die drehenden Laser! Sie werden immer schneller.',
  init(st) { st.a = rnd(st) * .4; st.n2 = 1; st.a += Math.PI / Math.max(2, st.p.length); st.sg = rnd(st) < .5 ? -1 : 1; },
  step(st, C, T) {
    st.v = Math.min(4.2, .75 + T * .00075) * Math.min(1, T / 60); st.n2 = T > 700 ? 3 : 2; if (T === 700) st.a += .01;
    const o = st.a; st.a += st.v * st.sg * DT; if (C.auth && T > 300 && T % 420 === 0 && rnd(st) < .6) { st.sg *= -1; emit(st, C, 'warn', 0, 0); }
    st.p.forEach((p, i) => { if (p.out) return; hop(st, C, i, 8); walk(p, C, 640, 4); stay(p, rad(C, i), 285, [[0, 0, 42]]); });
    bump(st, C, 0);
    if (C.auth && T > 70) st.p.forEach((p, i) => { if (p.out || p.z) return; const w = Math.atan2(p.y, p.x), d = H(p.x, p.y); for (let k = 0; k < st.n2; k++) if (Math.abs(turn(w, st.a + k / st.n2 * TAU)) * d < 10) kill(st, C, i); });
  },
  bot(st, i, C, m) {
    const p = st.p[i], w = Math.atan2(p.y, p.x), d = H(p.x, p.y); let t = 9; for (let k = 0; k < st.n2; k++) { let g = (turn(w, st.a + k / st.n2 * TAU) * st.sg + TAU) % TAU; t = Math.min(t, (g - 12 / d) / Math.max(.3, st.v)); }
    if (m.e === undefined || t > .5) m.e = .07 + Math.random() * (.09 + Math.min(.16, st.t * .00005)); const x = d < 170 ? p.x / d : d > 230 ? -p.x / d : 0, y = d < 170 ? p.y / d : d > 230 ? -p.y / d : 0; return [x, y, t < m.e];
  }
};
/* ==== 12 Sternschnuppen: q = fallende Dinge [x,y,Zeit,Art]; Art 0 Stern, 1 Gold, 2 Bombe; Zeit<0 liegt am Boden ==== */
GAMES.sterne = {
  name: 'Sternschnuppen', act: 'Spurt', time: 45, sum: 1, col: '#2b2f77', cdm: 80,
  goal: 'Fang die Sterne! Goldene zählen 3. Bomben kosten dich 2 Punkte. Die Schatten zeigen, wo etwas landet.',
  init(st) { st.q = []; },
  step(st, C, T) {
    st.p.forEach((p, i) => { dash(st, C, i, 360, 80); walk(p, C, 800, 3.6); stay(p, rad(C, i), 288); }); bump(st, C, 140);
    if (C.auth && T % Math.max(13, 30 - C.n * 2 - (T / 400 | 0)) === 0 && st.q.length < 16) { const a = rnd(st) * TAU, r = Math.sqrt(rnd(st)) * 255, k = rnd(st); st.q.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), 85, k < .12 ? 1 : k < .38 ? 2 : 0]); }
    st.q = st.q.filter(s => {
      s[2]--; if (s[3] === 2) { if (s[2] > 0) return true; emit(st, C, 'boom', s[0], s[1]); st.p.forEach((p, i) => { const d = H(p.x - s[0], p.y - s[1]); if (d < 62 + rad(C, i) * .5) { const v = to({ x: s[0], y: s[1] }, p.x, p.y); p.vx += v[0] * 480; p.vy += v[1] * 480; if (C.auth) p.s = Math.max(0, p.s - 2); } }); return false; }
      if (s[2] < 12) for (let i = 0; i < C.n; i++) { const p = st.p[i]; if (H(p.x - s[0], p.y - s[1]) < rad(C, i) + 14) { if (!C.auth) return false; p.s += s[3] ? 3 : 1; emit(st, C, s[3] ? 'gold' : 'coin', s[0], s[1], i); return false; } } return s[2] > -130;
    });
  },
  val: p => p.s, show: p => p.s,
  bot(st, i, C) {
    const p = st.p[i]; for (const s of st.q) if (s[3] === 2 && s[2] < 40 && H(s[0] - p.x, s[1] - p.y) < 95) { const v = to({ x: s[0], y: s[1] }, p.x, p.y); return [v[0], v[1], s[2] < 18]; }
    let b = null, bd = 1e9; for (const s of st.q) if (s[3] < 2) { let d = H(s[0] - p.x, s[1] - p.y) - (s[3] ? 130 : 0); st.p.forEach((q, j) => { if (j !== i && H(s[0] - q.x, s[1] - q.y) < d - 25) d += 90; }); if (d < bd) { bd = d; b = s; } }
    if (!b) return [...to(p, 0, 0), 0]; const d = H(b[0] - p.x, b[1] - p.y); return d < 12 ? [0, 0, 0] : [...to(p, b[0], b[1]), d > 90 && d < 190 && Math.random() < .2];
  }
};
/* ==== 13 Seifenkisten: Rennen auf einer Kleeblatt-Strecke, s = zurückgelegte Teilstücke ==== */
const ROAD = [...Array(72)].map((_, k) => { const a = -Math.PI / 2 + k / 72 * TAU, r = 196 + 44 * Math.cos(3 * (a + Math.PI / 2)); return [Math.cos(a) * r, Math.sin(a) * r]; }), LAPS = 5, ROADW = 47;
GAMES.rennen = {
  name: 'Seifenkisten', act: 'Turbo', time: 60, fix: 0, col: '#3d8f52', cdm: 170, pads: [12, 36, 60],
  goal: 'Fünf Runden im Uhrzeigersinn! Neben der Strecke wirst du langsam, gelbe Pfeile geben Schwung.',
  init(st, C) { st.p.forEach((p, i) => { const k = (71 - (i >> 1) * 2 + 72) % 72, a = ROAD[k], l = H(...a), o = (i % 2 ? 1 : -1) * 20; p.x = a[0] * (1 + o / l); p.y = a[1] * (1 + o / l); p.f = 0; p.k = k; p.s = k - 72; p.fin = 0; }); st.fe = 0; },
  near(x, y) { let b = 0, bd = 1e9; for (let k = 0; k < 72; k++) { const d = H(ROAD[k][0] - x, ROAD[k][1] - y); if (d < bd) { bd = d; b = k; } } return [b, bd]; },
  step(st, C) {
    st.p.forEach((p, i) => {
      if (p.fin) { p.vx *= .95; p.vy *= .95; p.x += p.vx * DT; p.y += p.vy * DT; return; }
      dash(st, C, i, 300, 170); const [k, d] = this.near(p.x, p.y), off = d > ROADW; walk(p, C, off ? 420 : 760, off ? 4.6 : 3.3); stay(p, rad(C, i), 298, [[0, 0, 60]]);
      const g = (k - p.k + 108) % 72 - 36; if (Math.abs(g) <= 7) { p.k = k; p.s += g; }
      if (this.pads.includes(k) && !off && !p.bo) { const q = ROAD[(k + 2) % 72], v = to({ x: ROAD[k][0], y: ROAD[k][1] }, q[0], q[1]); p.vx += v[0] * 190; p.vy += v[1] * 190; p.bo = 40; emit(st, C, 'dash', p.x, p.y, i); } if (p.bo > 0) p.bo--;
      if (C.auth && p.s >= LAPS * 72) { p.fin = st.t; if (!st.fe) st.fe = st.t; emit(st, C, 'gold', p.x, p.y, i); }
    });
    bump(st, C, 90); if (C.auth && st.fe && (st.t > st.fe + 480 || st.p.every(p => p.fin))) gameOver(st, C);
  },
  val: p => p.fin ? 1e6 - p.fin : p.s, show: p => p.fin ? 'Ziel' : clamp(Math.floor(p.s / 72) + 1, 1, LAPS) + '/' + LAPS,
  bot(st, i, C, m) { const p = st.p[i]; if (m.w === undefined || Math.random() < .04) m.w = (Math.random() - .5) * 44; const q = ROAD[(p.k + 6) % 72], l = H(...q), v = to(p, q[0] * (1 + m.w / l), q[1] * (1 + m.w / l)); return [v[0], v[1], this.near(p.x, p.y)[1] < 30 && Math.cos(p.f) * v[0] + Math.sin(p.f) * v[1] > .9 && Math.random() < .3]; }
};
/* ==== 14 Eisstock: b = Stöcke [x,y,vx,vy,Besitzer], q = Schwung beim Halten, n = Stöcke übrig ==== */
const RINGS = [[34, 5], [78, 3], [124, 1]];
GAMES.eisstock = {
  name: 'Eisstock', act: 'Schwung', time: 45, sum: 1, hold: 1, quick: 1, fix: 1, col: '#2d7fa6', cdm: 0, sr: 262,
  goal: 'Zielen, Knopf halten, im richtigen Moment loslassen! Je näher dein Stock an der Mitte liegt, desto mehr Punkte: 5, 3 oder 1.',
  init(st) { st.b = []; st.sl = 0; st.p.forEach(p => { p.n = 5; p.q = 0; p.f = Math.atan2(-p.y, -p.x); }); },
  pow: q => 170 + (q > 60 ? 120 - q : q) * 3.4,
  step(st, C) {
    const R = 17 * C.sz;
    st.p.forEach((p, i) => {
      const mid = Math.atan2(-p.y, -p.x), [x, y] = DIR[p.i]; if (x || y) p.f += clamp(turn(mid + clamp(turn(Math.atan2(y, x), mid), -.8, .8), p.f), -.03, .03);
      if (p.i > 40 && p.n > 0 && p.cd <= 0) { p.q = p.q >= 119 ? 1 : p.q + 1; }
      else if (p.q > 0) { const v = this.pow(p.q), c = Math.cos(p.f), s = Math.sin(p.f); st.b.push([p.x + c * 42, p.y + s * 42, c * v, s * v, i]); p.n--; p.q = 0; p.cd = 80; emit(st, C, 'throw', p.x, p.y, i); }
    });
    let mv = 0; for (const b of st.b) { const v = H(b[2], b[3]); if (v > 0) { const n = Math.max(0, v - 150 * DT); b[2] *= n / v; b[3] *= n / v; b[0] += b[2] * DT; b[1] += b[3] * DT; if (n) mv = 1; } }
    for (let i = 0; i < st.b.length; i++) for (let j = i + 1; j < st.b.length; j++) { const a = st.b[i], b = st.b[j], dx = b[0] - a[0], dy = b[1] - a[1], d = H(dx, dy) || 1; if (d >= 2 * R) continue; const nx = dx / d, ny = dy / d, o = R - d / 2, v = (a[2] - b[2]) * nx + (a[3] - b[3]) * ny; a[0] -= nx * o; a[1] -= ny * o; b[0] += nx * o; b[1] += ny * o; if (v > 0) { a[2] -= nx * v * .92; a[3] -= ny * v * .92; b[2] += nx * v * .92; b[3] += ny * v * .92; if (v > 60) emit(st, C, 'hit', a[0] + nx * R, a[1] + ny * R); } }
    st.b = st.b.filter(b => H(b[0], b[1]) < 292); st.p.forEach((p, i) => p.s = st.b.reduce((n, b) => { if (b[4] !== i) return n; const d = H(b[0], b[1]), g = RINGS.find(g => d < g[0] + R * .4); return n + (g ? g[1] : 0); }, 0));
    st.sl = mv || st.p.some(p => p.n) ? 0 : st.sl + 1; if (C.auth && st.sl > 50) { if (st.ot || !this.tie(st, C)) gameOver(st, C); else { st.ot = 1; st.end = Math.max(st.end, st.t + 600); st.p.forEach(p => p.n = 1); st.sl = 0; emit(st, C, 'ot', 0, 0); } }
  },
  tie(st, C) { const v = [...groupVals(st, C).values()], t = Math.max(...v); return v.filter(x => x === t).length > 1; },
  val: p => p.s, show: p => p.s,
  bot(st, i, C, m) {
    const p = st.p[i]; if (!p.n) return [0, 0, 0]; if (!p.q && !m.go) { m.go = st.t + 20 + Math.random() * 70; const foeIn = st.b.filter(b => foe(C, b[4], i) && H(b[0], b[1]) < 80)[0], a = Math.random() < .35 && foeIn ? foeIn : [0, 0], w = Math.atan2(a[1] - p.y, a[0] - p.x) + (Math.random() - .5) * .16; m.a = [Math.cos(w), Math.sin(w)]; m.q = clamp((Math.sqrt(300 * (H(p.x - a[0], p.y - a[1]) - 42)) + (a[0] ? 45 : 0) - 170) / 3.4 + (Math.random() - .5) * 20, 3, 60); }
    if (st.t < m.go) return [...m.a, 0]; if (p.q >= m.q) { m.go = 0; return [...m.a, 0]; } return [...m.a, 1];
  }
};
/* ==== 15 Stuhltanz: m > 0 = Musik läuft noch so lange, c = Stühle [x,y,Besitzer], w = Schritte seit Musikstopp ==== */
GAMES.stuhl = {
  name: 'Stuhltanz', act: 'Rempeln', time: 100, surv: 1, col: '#c2477f', cdm: 80, sr: 190,
  goal: 'Lauf, solange die Musik spielt! Stoppt sie, fallen Stühle vom Himmel, aber einer zu wenig. Wer stehen bleibt, ist raus.',
  init(st) { st.p.forEach(p => p.sit = -1); this.play(st); },
  play(st) { st.m = 170 + rnd(st) * 230 | 0; st.c = []; st.w = 0; st.p.forEach(p => p.sit = -1); },
  step(st, C) {
    const live = st.p.filter(p => !p.out).length;
    if (st.m > 0) { if (--st.m <= 0) { if (!C.auth) st.m = 1; else { for (let k = 0, z = 0; k < live - 1 && z < 300; z++) { const a = rnd(st) * TAU, r = Math.sqrt(rnd(st)) * 230, x = Math.round(Math.cos(a) * r), y = Math.round(Math.sin(a) * r); if (st.c.every(c => H(c[0] - x, c[1] - y) > 75)) { st.c.push([x, y, -1]); k++; } } st.w = 0; emit(st, C, 'stop', 0, 0); } } } else st.w++;
    st.p.forEach((p, i) => { if (p.out || p.sit >= 0) return; dash(st, C, i, 340, 80); walk(p, C, 800, 3.5); stay(p, rad(C, i), 290); });
    for (let i = 0; i < C.n; i++) if (st.p[i].sit >= 0) st.p[i].z = 1; bump(st, C, 170); for (const p of st.p) p.z = 0;
    if (!C.auth || st.m > 0) return;
    if (st.w > 34) st.c.forEach((c, k) => { if (c[2] >= 0) return; let b = -1, bd = 30; st.p.forEach((p, i) => { const d = H(p.x - c[0], p.y - c[1]); if (!p.out && p.sit < 0 && d < bd) { bd = d; b = i; } }); if (b >= 0) { const p = st.p[b]; c[2] = b; p.sit = k; p.x = c[0]; p.y = c[1] - 10; p.vx = p.vy = 0; emit(st, C, 'coin2', c[0], c[1], b); } });
    if (st.w > 40 && (st.c.every(c => c[2] >= 0) || st.w > 600)) { if (st.w <= 600 || st.p.some(p => p.sit >= 0)) st.p.forEach((p, i) => { if (!p.out && p.sit < 0) kill(st, C, i); }); this.play(st); }
  },
  bot(st, i, C, m) {
    const p = st.p[i]; if (p.sit >= 0) return [0, 0, 0]; if (st.m > 0) { m.re = 0; const d = H(p.x, p.y) || 1, k = d < 110 ? .7 : d > 210 ? -.7 : 0; return [-p.y / d + p.x / d * k, p.x / d + p.y / d * k, 0]; } if (!m.re) m.re = 6 + Math.random() * 26; if (st.w < m.re) return [0, 0, 0];
    let b = null, bd = 1e9; for (const c of st.c) if (c[2] < 0) { let d = H(c[0] - p.x, c[1] - p.y); st.p.forEach((q, j) => { if (j !== i && !q.out && q.sit < 0 && H(c[0] - q.x, c[1] - q.y) < d - 30) d += 70; }); if (d < bd) { bd = d; b = c; } } return b ? [...to(p, b[0], b[1]), bd > 70 && bd < 170 && Math.random() < .3] : [0, 0, 0];
  }
};
/* ==== 16 Pupsalarm: q = Bohnen [x,y], c = Wolken [x,y,Restzeit,Besitzer,Radius], p.b = gefutterte Bohnen ==== */
GAMES.pups = {
  name: 'Pupsalarm', act: 'Pupsen', time: 45, sum: 1, col: '#8a7a2f', cdm: 0,
  goal: 'Futtere Bohnen und lass dann einen fahren! Wer in deine Wolke gerät, kippt um, und du bekommst 1 Punkt. Mehr Bohnen, mehr Wumms!',
  init(st) { st.q = []; st.c = []; st.p.forEach(p => { p.b = 1; p.fz = 0; p.hv = 0; }); for (let k = 0; k < 6; k++) this.bean(st); },
  bean(st) { const a = rnd(st) * TAU, r = Math.sqrt(rnd(st)) * 260; st.q.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]); },
  step(st, C, T) {
    st.p.forEach((p, i) => {
      if (p.hv > 0) p.hv--; if (p.d > 0) p.d--; if (p.fz > 0) { p.fz--; p.vx *= .9; p.vy *= .9; p.x += p.vx * DT; p.y += p.vy * DT; } else {
        walk(p, C, 780, 3.6);
        if (press(p) && p.b > 0) { const c = Math.cos(p.f), s = Math.sin(p.f), R = 44 + p.b * 13; st.c.push([p.x - c * R * .6, p.y - s * R * .6, 130, i, R]); p.vx += c * (170 + p.b * 65); p.vy += s * (170 + p.b * 65); p.d = 14; p.cd = 25; p.b = 0; emit(st, C, 'pups', p.x, p.y, i); }
        if (C.auth && p.b < 5) st.q = st.q.filter(q => { if (p.b >= 5 || H(q[0] - p.x, q[1] - p.y) > rad(C, i) + 12) return true; p.b++; emit(st, C, 'happs', q[0], q[1], i); return false; });
      } stay(p, rad(C, i), 290);
    });
    bump(st, C, 60); st.c = st.c.filter(c => --c[2] > 0);
    for (const c of st.c) if (c[2] < 124) st.p.forEach((p, i) => { if (!foe(C, i, c[3]) || p.hv || H(p.x - c[0], p.y - c[1]) > c[4] + 6) return; p.hv = 130; p.fz = 48; if (C.auth) { st.p[c[3]].s++; emit(st, C, 'coin', p.x, p.y, c[3]); } });
    if (C.auth && st.q.length < 5 + C.n && T % 24 === 0) this.bean(st);
  },
  val: p => p.s, show: p => p.s,
  bot(st, i, C) {
    const p = st.p[i]; for (const c of st.c) if (foe(C, i, c[3]) && !p.hv && H(p.x - c[0], p.y - c[1]) < c[4] + 34) return [...flee(p, { x: c[0], y: c[1] }, 290), 0];
    const [j, d] = near(st, C, i, q => q.hv < 10); if (p.b >= 2 && j >= 0) { const q = st.p[j], v = to(p, q.x, q.y); if (d < 50 + p.b * 9) return [-v[0], -v[1], Math.cos(p.f) * v[0] + Math.sin(p.f) * v[1] < .2]; if (p.b >= 4 || d < 130) return [...v, 0]; }
    let b = null, bd = 1e9; for (const q of st.q) { const e = H(q[0] - p.x, q[1] - p.y) + Math.random() * 30; if (e < bd) { bd = e; b = q; } } return b ? [...to(p, ...b), 0] : [...to(p, 0, 0), 0];
  }
};
/* ==== 17 Hühnerdiebe: h = Hühner [x,y,vx,vy,Träger], nx/ny = eigenes Nest, k = getragenes Huhn ==== */
GAMES.huhn = {
  name: 'Hühnerdiebe', act: 'Spurt', time: 50, sum: 1, col: '#c98a2b', cdm: 95, sr: 238,
  goal: 'Fang die Hühner und trag sie in dein Nest! Wer dich anrempelt, während du eins trägst, lässt es wieder entwischen.',
  init(st, C) { st.h = []; st.p.forEach(p => { p.nx = Math.round(p.x); p.ny = Math.round(p.y); p.k = -1; p.hv = 0; }); for (let k = 0; k < Math.min(7, C.n + 2); k++) { const a = rnd(st) * TAU, r = 30 + rnd(st) * 100; st.h.push([Math.cos(a) * r, Math.sin(a) * r, 0, 0, -1]); } },
  step(st, C) {
    st.p.forEach((p, i) => { if (p.hv > 0) p.hv--; dash(st, C, i, 350, 95); walk(p, C, p.k >= 0 ? 660 : 800, 3.6); stay(p, rad(C, i), 290); });
    bump(st, C, 130, (i, j) => { if (!foe(C, i, j)) return; for (const a of [i, j]) { const p = st.p[a]; if (p.k < 0 || p.hv) continue; const h = st.h[p.k]; h[4] = -1; h[2] = Math.cos(st.t) * 260; h[3] = Math.sin(st.t) * 260; p.k = -1; p.hv = 40; emit(st, C, 'gack', p.x, p.y, a); } });
    st.h.forEach((h, k) => {
      if (h[4] >= 0) { const p = st.p[h[4]]; h[0] = p.x; h[1] = p.y; if (C.auth && H(p.x - p.nx, p.y - p.ny) < 42) { p.s++; p.k = -1; emit(st, C, 'coin', p.x, p.y - 20, h[4]); const a = rnd(st) * TAU; h[0] = Math.cos(a) * 60; h[1] = Math.sin(a) * 60; h[2] = h[3] = 0; h[4] = -1; } return; }
      let b = null, bd = 120; for (const p of st.p) { const d = H(p.x - h[0], p.y - h[1]); if (d < bd && p.k < 0) { bd = d; b = p; } } const w = Math.sin(st.t * .021 + k * 2.3) * 3 + k; let ax = Math.cos(w) * 150, ay = Math.sin(w) * 150; if (b) { const v = to(b, h[0], h[1]); ax = v[0] * 620 + ax * .5; ay = v[1] * 620 + ay * .5; }
      const d = H(h[0], h[1]); if (d > 190) { ax -= h[0] / d * (d - 190) * 9; ay -= h[1] / d * (d - 190) * 9; } h[2] = (h[2] + ax * DT) * .955; h[3] = (h[3] + ay * DT) * .955; h[0] += h[2] * DT; h[1] += h[3] * DT; const e = H(h[0], h[1]); if (e > 275) { h[0] *= 275 / e; h[1] *= 275 / e; }
      if (C.auth) for (let i = 0; i < C.n; i++) { const p = st.p[i]; if (p.k < 0 && !p.hv && H(p.x - h[0], p.y - h[1]) < rad(C, i) + 13) { p.k = k; h[4] = i; emit(st, C, 'gack', h[0], h[1], i); break; } }
    });
  },
  val: p => p.s, show: p => p.s,
  bot(st, i, C) {
    const p = st.p[i]; if (p.k >= 0) { const [j, d] = near(st, C, i), v = to(p, p.nx, p.ny); if (j >= 0 && d < 85) { const f = to(st.p[j], p.x, p.y); return [v[0] + f[0] * .7, v[1] + f[1] * .7, Math.random() < .3]; } return [...v, Math.random() < .08]; }
    let b = null, bd = 1e9; st.h.forEach(h => { let d = H(h[0] - p.x, h[1] - p.y) + Math.random() * 25; if (h[4] >= 0) { if (!foe(C, i, h[4])) return; d += 70; } if (d < bd) { bd = d; b = h; } }); if (!b) return [...to(p, 0, 0), 0]; return [...to(p, b[0] + b[2] * .15, b[1] + b[3] * .15), bd < 120 && Math.random() < .3];
  }
};
/* ==== 18 Oma guckt!: g = 0 Oma strickt, 1 dreht sich gleich um, 2 guckt; m = Restzeit der Phase ==== */
GAMES.oma = {
  name: 'Oma guckt!', act: 'Hechten', time: 50, sum: 1, fix: 1, quick: 1, col: '#5d8f4e', cdm: 90,
  goal: 'Stibitze Omas Kuchen! Schleich los, solange sie strickt. Dreht sie sich um, sofort stehen bleiben, sonst musst du ganz zurück.',
  init(st, C) { st.g = 0; st.m = 110; st.w = 0; st.p.forEach((p, i) => { p.x = -220 + 440 * (i + .5) / C.n; p.y = 245; p.f = -Math.PI / 2; p.hv = 0; }); },
  home(p) { p.y = 245; p.vx = p.vy = 0; p.d = 0; p.hv = 30; },
  step(st, C) {
    if (st.g === 2) st.w++; else st.w = 0; // so lange guckt sie schon; kurze Schonfrist für langsame Leitungen
    if (--st.m <= 0) { if (!C.auth) { if (st.g === 1) { st.g = 2; st.m = 50; } else st.m = 1; } else { st.g = (st.g + 1) % 3; st.m = st.g === 0 ? 55 + rnd(st) * 130 | 0 : st.g === 1 ? 32 : 50 + rnd(st) * 60 | 0; if (st.g) emit(st, C, st.g === 1 ? 'hm' : 'guck', 0, -250); } }
    st.p.forEach((p, i) => {
      if (p.hv > 0) { p.hv--; return; } dash(st, C, i, 330, 90); walk(p, C, 800, 7); const r = rad(C, i); p.x = clamp(p.x, -285 + r, 285 - r); p.y = clamp(p.y, -225, 262);
      if (!C.auth) return; if (st.g === 2 && st.w > 12 && (p.i % 41 || H(p.vx, p.vy) > 45)) { if (p.y < 215) { emit(st, C, 'erwischt', p.x, p.y, i); this.home(p); } } else if (p.y < -185 && Math.abs(p.x) < 200) { p.s++; emit(st, C, 'gold1', p.x, p.y, i); this.home(p); }
    }); bump(st, C, 60);
  },
  val: p => p.s, show: p => p.s,
  bot(st, i, C, m) {
    const p = st.p[i], L = C.lvls ? C.lvls[i] : C.lvl; if (st.g === 0) { m.re = undefined; if (m.go === undefined) m.go = st.m - 3 - Math.random() * 18; if (st.m > m.go) return [0, 0, 0]; return [clamp(-p.x / 260, -.5, .5) * (p.y < 0 ? 1 : .2), -1, Math.random() < .12]; }
    m.go = undefined; if (m.re === undefined) m.re = 4 + Math.random() * [60, 48, 39][L]; return (st.g === 1 ? 32 - st.m : 32 + st.w) > m.re ? [0, 0, 0] : [0, -1, 0];
  }
};
/* ==== 19 Wilder Stier: b = Stiere [x,y,Winkel,Phase,Restzeit,Ziel]; Phase 0 scharren, 1 rennen, 2 benommen ==== */
GAMES.stier = {
  name: 'Wilder Stier', act: 'Hechten', time: 60, surv: 1, col: '#b5532d', cdm: 75, posts: posts(3, 125, 30, .5), sr: 200,
  goal: 'Weich dem wütenden Stier aus! Lock ihn gegen die Fässer, dann ist er kurz benommen. Jeder hat 2 Herzen.',
  init(st) { st.b = [[0, 0, 0, 2, 90, 0]]; st.p.forEach(p => { p.l = 2; p.hv = 0; }); },
  step(st, C, T) {
    if (C.auth && (T === 780 || T === 1700)) st.b.push([0, 0, 0, 2, 60, 0]);
    st.p.forEach((p, i) => { if (p.out) return; if (p.hv > 0) p.hv--; dash(st, C, i, 380, 75); walk(p, C, 780, 3.5); stay(p, rad(C, i), 290, this.posts); }); bump(st, C, 170);
    st.b.forEach(b => {
      b[4]--; if (b[3] === 0) { const q = st.p[b[5]]; if (q && !q.out && b[4] > 9) b[2] += clamp(turn(Math.atan2(q.y - b[1], q.x - b[0]), b[2]), -.11, .11); if (b[4] <= 0) { b[3] = 1; b[4] = 150; emit(st, C, 'muh', b[0], b[1]); } }
      else if (b[3] === 1) { const v = 400 + Math.min(200, T * .07); b[0] += Math.cos(b[2]) * v * DT; b[1] += Math.sin(b[2]) * v * DT; const o = { x: b[0], y: b[1] }, far = H(o.x, o.y) > 262, n = solid(o, 28, 290, this.posts); if (n) { b[0] = o.x; b[1] = o.y; b[3] = 2; b[4] = far ? 22 : 80; emit(st, C, 'bam', o.x, o.y); } else st.p.forEach((p, i) => { if (p.out || p.hv || H(p.x - b[0], p.y - b[1]) > 30 + rad(C, i) * .85) return; p.hv = 80; p.vx = Math.cos(b[2]) * 430; p.vy = Math.sin(b[2]) * 430; if (C.auth) { p.l--; emit(st, C, 'boom', p.x, p.y, i); if (p.l <= 0) kill(st, C, i); } }); }
      else if (b[4] <= 0) { if (!C.auth) b[4] = 1; else { const a = st.p.map((p, i) => i).filter(i => !st.p[i].out); b[5] = a[rnd(st) * a.length | 0] || 0; b[3] = 0; b[4] = Math.max(26, 56 - T / 90 | 0); } }
    });
  },
  show: p => p.l + ' ♥',
  bot(st, i, C, m) {
    const p = st.p[i], L = C.lvls ? C.lvls[i] : C.lvl, see = [135, 215, 340][L]; for (const b of st.b) { if (b[3] === 2) continue; const c = Math.cos(b[2]), s = Math.sin(b[2]), dx = p.x - b[0], dy = p.y - b[1], a = dx * c + dy * s, w = dx * -s + dy * c; if (b[3] === 0 && (b[5] !== i || b[4] > [6, 14, 22][L])) continue; if (a > -20 && a < see && Math.abs(w) < 62) { const q = Math.abs(w) < 8 ? (m.s || 1) : Math.sign(w); m.s = q; return [-s * q - p.x / 900, c * q - p.y / 900, a < 170 && Math.random() < .35]; } }
    if (Math.random() < .05) m.s = -(m.s || 1); const d = H(p.x, p.y) || 1, k = d > 225 ? -.8 : d < 150 ? .8 : 0, s = m.s || 1; return [...around(p, [-p.y / d * s * .8 + p.x / d * k, p.x / d * s * .8 + p.y / d * k], this.posts), 0];
  }
};
/* ==== 20 Dicke Backe: q = Größe des Ballons, m = geheime Platzgrenze, lk = Knopf erst loslassen ==== */
GAMES.backe = {
  name: 'Dicke Backe', still: 1, act: 'Pusten', time: 40, sum: 1, hold: 1, quick: 1, fix: 1, col: '#d2568c', cdm: 0, sr: 205,
  goal: 'Knopf halten und den Ballon aufpusten! Rechtzeitig loslassen bringt Punkte, große Ballons viel mehr. Platzt er, gibt es nichts.',
  init(st) { st.p.forEach(p => { p.q = 0; p.lk = 0; p.hv = 0; this.fresh(st, p); p.f = Math.atan2(-p.y, -p.x); }); },
  fresh(st, p) { p.m = 55 + Math.sqrt(rnd(st)) * 165 | 0; },
  worth: q => Math.floor((q / 24) ** 1.5),
  step(st, C) {
    st.p.forEach((p, i) => {
      if (p.hv > 0) p.hv--; const a = p.i > 40; if (!a) p.lk = 0;
      if (a && !p.lk && p.cd <= 0) { p.q++; if (C.auth && p.q >= p.m) { emit(st, C, 'peng', p.x, p.y, i); p.q = 0; p.lk = 1; p.cd = 45; p.hv = 45; this.fresh(st, p); } }
      else if (p.q > 0 && !a) { if (C.auth) { const w = this.worth(p.q); p.s += w; if (w) emit(st, C, 'plus', p.x, p.y - 40, w); this.fresh(st, p); } p.q = 0; p.cd = 18; }
    });
  },
  val: p => p.s, show: p => p.s,
  bot(st, i, C, m) { const p = st.p[i], L = C.lvls ? C.lvls[i] : C.lvl; if (p.lk || p.cd > 0) { m.w = 0; return [0, 0, 0]; } if (!m.w) m.w = 1 + [25, 55, 90][L] + Math.random() * [150, 105, 55][L]; if (p.q >= m.w) { m.w = 0; return [0, 0, 0]; } return [0, 0, 1]; }
};
const IDS = Object.keys(GAMES);
/* Spielstand für die Leitung: runden, Listen kürzen */
const packSt = (st, C) => JSON.parse(JSON.stringify(C.G.pack ? C.G.pack(st) : st, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v));
const openSt = (o, C) => { const st = JSON.parse(JSON.stringify(o)); return C.G.unpack ? C.G.unpack(st) : st; };
