'use strict';
/* Alles Sichtbare und Hörbare: Figuren, Arenen, Funken, Töne */
const INK = '#1c1747', $ = s => document.querySelector(s), cv = $('#cv'), g2 = cv.getContext('2d');
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const MON = [['Zottel', '#ee4034', '#b3211d'], ['Kuno', '#2f7bff', '#1a4fb8'], ['Lurchi', '#2fb457', '#1a7a38'], ['Puschel', '#ff7dbd', '#cf4589'], ['Tinte', '#8f57ea', '#5c2eb0'], ['Funzel', '#ffb321', '#cc7e00']];
const TEAM = [['Team Blau', '#2f7bff'], ['Team Rot', '#ee4034']];
const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); };
const oval = (g, x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); };
const fs = (g, f, w = 3) => { g.fillStyle = f; g.fill(); if (w) { g.lineWidth = w; g.strokeStyle = INK; g.stroke(); } };

function shape(g, c) { // Körperumriss je Figur, Radius etwa 50
  g.beginPath();
  if (c === 0) { for (let k = 0; k < 32; k++) { const a = k / 32 * TAU, q = k % 2 ? 44 : 54; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); }
  else if (c === 4) { g.moveTo(-46, 40); g.bezierCurveTo(-60, -70, 60, -70, 46, 40); for (let k = 3; k >= 0; k--) g.quadraticCurveTo(-34.5 + k * 23, 62, -46 + k * 23, 40); g.closePath(); }
  else if (c === 2) g.ellipse(0, 4, 52, 45, 0, 0, TAU);
  else if (c === 1) { g.moveTo(-46, 10); g.bezierCurveTo(-50, -62, 50, -62, 46, 10); g.bezierCurveTo(44, 58, -44, 58, -46, 10); }
  else g.ellipse(0, 0, c === 5 ? 44 : 48, 49, 0, 0, TAU);
}
/* Monster: c = Figur, r = Radius, f = Blickrichtung, o = {z: Höhe, hurt, t, ring} */
function mon(g, c, x, y, r, f = Math.PI / 2, o = {}) {
  const [, A, B] = MON[c], t = o.t || 0, wob = o.run ? Math.sin(t * .35 + c) * .07 : Math.sin(t * .06 + c) * .02;
  if (o.shadow !== 0) { g.fillStyle = 'rgba(12,10,40,.28)'; oval(g, x, y + r * .85, r * (1 - (o.z || 0) * .35), r * .35); g.fill(); }
  if (o.ring) { g.strokeStyle = o.ring; g.lineWidth = 5; oval(g, x, y + r * .8, r * 1.2, r * .5); g.stroke(); }
  g.save(); g.translate(x, y - (o.z || 0) * 42); g.scale(r / 50 * (1 + wob), r / 50 * (1 - wob)); g.lineJoin = g.lineCap = 'round';
  for (const s of [-1, 1]) { oval(g, s * 19, 46 + (o.run ? Math.sin(t * .35) * s * 5 : 0), 14, 9); fs(g, B, 5); }
  if (c === 1) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 20, -40); g.quadraticCurveTo(s * 50, -44, s * 44, -72); g.quadraticCurveTo(s * 34, -54, s * 8, -48); fs(g, '#fff3d0', 5); }
  if (c === 3) for (const s of [-1, 1]) { oval(g, s * 22, -60, 12, 30, s * .25); fs(g, A, 5); oval(g, s * 22, -58, 5, 19, s * .25); fs(g, '#ffd0e6', 0); }
  if (c === 5) { g.beginPath(); g.moveTo(0, -44); g.quadraticCurveTo(4, -66, 18, -72); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); circ(g, 20, -74, 10); fs(g, t % 60 < 40 ? '#fffbd0' : '#ff6a4a', 5); }
  shape(g, c);
  g.fillStyle = A; g.fill(); g.save(); g.clip(); g.fillStyle = B; g.globalAlpha = .55; g.beginPath(); g.ellipse(0, 0, 80, 80, 0, 0, TAU); g.ellipse(-10, -14, 56, 54, 0, 0, TAU, true); g.fill(); g.globalAlpha = .45; g.fillStyle = '#fff'; oval(g, -20, -30, 13, 7, -.6); g.fill(); g.restore();
  shape(g, c); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  const lx = Math.cos(f) * 10, ly = Math.sin(f) * 8, blink = (t + c * 37) % 190 < 7 && t;
  const eye = (ex, ey, q) => { circ(g, ex, ey, q); fs(g, '#fff', 4); if (o.hurt) { g.lineWidth = 5; g.beginPath(); g.moveTo(ex - 6, ey - 6); g.lineTo(ex + 6, ey + 6); g.moveTo(ex + 6, ey - 6); g.lineTo(ex - 6, ey + 6); g.stroke(); } else if (blink) { circ(g, ex, ey, q - 1); g.fillStyle = B; g.fill(); } else { circ(g, ex + lx * q / 16, ey + ly * q / 16, q * .5); g.fillStyle = INK; g.fill(); circ(g, ex + lx * q / 16 - 2, ey + ly * q / 16 - 3, q * .17); g.fillStyle = '#fff'; g.fill(); } };
  if (c === 1) eye(lx, -10 + ly * .5, 21); else if (c === 2) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 20, -28); g.lineTo(s * 22, -46); g.lineWidth = 16; g.strokeStyle = INK; g.stroke(); g.lineWidth = 8; g.strokeStyle = A; g.stroke(); g.strokeStyle = INK; eye(s * 22, -50, 15); } } else { eye(-17 + lx * .6, -10 + ly * .6, 14); eye(17 + lx * .6, -10 + ly * .6, 14); }
  g.strokeStyle = INK; g.lineWidth = 5; const my = c === 2 ? 4 : 20; g.beginPath(); if (o.hurt) { g.ellipse(lx * .6, my + 4, 9, 10, 0, 0, TAU); fs(g, '#5a1030', 4); } else { g.moveTo(-17 + lx * .6, my); g.quadraticCurveTo(lx * .6, my + 20, 17 + lx * .6, my); g.closePath(); fs(g, '#5a1030', 4); g.fillStyle = '#fff'; g.beginPath(); g.rect(-8 + lx * .6, my + 1, 6, 6); if (c !== 3) g.rect(4 + lx * .6, my + 1, 6, 6); g.fill(); }
  g.restore();
}
const face = MON.map((_, c) => { const k = document.createElement('canvas'); k.width = k.height = 144; mon(k.getContext('2d'), c, 72, 82, 48, Math.PI / 2, { shadow: 0 }); return k.toDataURL(); });

/* ---- Arenen ---- */
const heart = (g, x, y, s) => { g.beginPath(); g.moveTo(x, y + s); g.bezierCurveTo(x - s * 2, y - s * .4, x - s * .8, y - s * 1.5, x, y - s * .4); g.bezierCurveTo(x + s * .8, y - s * 1.5, x + s * 2, y - s * .4, x, y + s); fs(g, '#ff4d5e', 2); };
const star = (g, x, y, r, a, f) => { g.beginPath(); for (let k = 0; k < 10; k++) { const q = k % 2 ? r * .5 : r, w = a + k / 10 * TAU; g.lineTo(x + Math.cos(w) * q, y + Math.sin(w) * q); } g.closePath(); fs(g, f, 3); };
const crown = (g, x, y, s) => { g.beginPath(); for (const [a, b] of [[-1, .5], [-1.15, -.6], [-.5, -.05], [0, -.9], [.5, -.05], [1.15, -.6], [1, .5]]) g.lineTo(x + a * s, y + b * s); g.closePath(); fs(g, '#ffd63d', 3); circ(g, x, y + s * .15, s * .17); fs(g, '#ee4034', 0); };
function podium(g, R, top, side, rim) { circ(g, 0, 20, R); fs(g, side, 5); circ(g, 0, 0, R); fs(g, top, 5); if (rim) { circ(g, 0, 0, R - 10); g.lineWidth = 7; g.strokeStyle = rim; g.stroke(); } }
function post(g, [x, y, r], a, b) { g.fillStyle = 'rgba(12,10,40,.25)'; oval(g, x + 6, y + 12, r, r * .9); g.fill(); circ(g, x, y, r); fs(g, b, 4); circ(g, x, y - 7, r * .82); fs(g, a, 3); }
const ring = (g, x, y, r, w, c) => { circ(g, x, y, r); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
/* W = {st, C, t, pos(i), chr(i), team, me[]} */
function who(g, W, i, r, o = {}) {
  const { st, C } = W, p = st.p[i], [x, y] = W.pos(i); let q = r; if (p.out) { const k = 1 - (st.t - p.out) / 40; if (k <= 0) return; q *= k; }
  const up = p.z > 0 ? Math.sin(Math.min(1, p.z / (C.mod === 'moon' ? 58 : 34)) * Math.PI) : 0;
  mon(g, W.chr(i), x, y, q, p.f, { t: W.t, z: up, run: H(p.vx, p.vy) > 40, hurt: p.out || p.hv > 0 && C.gid !== 'schnee' || p.fz > 0, ring: W.team ? TEAM[C.grp[i]][1] : 0, ...o });
  if (p.d > 0) ring(g, x, y, q * 1.25, 4, 'rgba(255,255,255,.7)');
  if (W.me.includes(i) && !p.out) { const h = y - q * 1.75 - up * 42 - (o.lift || 0); g.beginPath(); g.moveTo(x - 9, h - 9); g.lineTo(x + 9, h - 9); g.lineTo(x, h + 4); g.closePath(); fs(g, '#fff', 3); const m = C.G.cdm; if (p.cd > 0 && m > 50) { g.beginPath(); g.arc(x, y, q * 1.35, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - Math.min(1, p.cd / m))); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); } }
}
function all(g, W, o) { W.st.p.map((p, i) => i).sort((a, b) => W.pos(a)[1] - W.pos(b)[1]).forEach(i => who(g, W, i, rad(W.C, i), o ? o(W.st.p[i], i) : {})); }
const DRAW = {
  schubs(g, W) { const R = W.st.R; podium(g, R, '#ffd9a0', '#a8331b'); g.save(); circ(g, 0, 0, Math.max(0, R - 3)); g.clip(); for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 300, k / 12 * TAU, (k + .5) / 12 * TAU); g.fillStyle = '#ffc46e'; g.fill(); } g.restore(); if (R > 60) { circ(g, 0, 0, 46); fs(g, '#fff', 4); star(g, 0, 0, 30, -Math.PI / 2, '#ee4034'); } all(g, W); },
  panzer(g, W) {
    const { st, C } = W; podium(g, 294, '#cbb884', '#5e4c28'); g.strokeStyle = 'rgba(120,95,45,.28)'; g.lineWidth = 9; for (const r of [70, 200, 250]) { g.setLineDash([16, 12]); circ(g, 0, 0, r); g.stroke(); } g.setLineDash([]);
    C.G.posts.forEach(p => post(g, p, '#e8763a', '#8a3a14'));
    st.p.forEach((p, i) => { if (p.out && st.t - p.out > 40) return; const [x, y] = W.pos(i), r = rad(C, i), c = MON[W.chr(i)]; if (p.out) { mon(g, W.chr(i), x, y, r * (1 - (st.t - p.out) / 40), p.f, { hurt: 1 }); return; }
      g.save(); g.translate(x, y); g.fillStyle = 'rgba(12,10,40,.25)'; oval(g, 4, 9, r * 1.1, r); g.fill(); g.rotate(p.f); if (p.hv % 8 > 4) g.globalAlpha = .45; g.scale(r / 24, r / 24);
      for (const s of [-1, 1]) { g.beginPath(); g.roundRect(-25, s * 19 - 7, 50, 14, 5); fs(g, '#3c3a52', 3); g.lineWidth = 2; for (let k = -2; k < 3; k++) { const u = k * 10 + (H(p.vx, p.vy) > 20 ? W.t % 10 : 0) - 3; g.beginPath(); g.moveTo(u, s * 19 - 6); g.lineTo(u, s * 19 + 6); g.stroke(); } }
      g.beginPath(); g.roundRect(-21, -17, 42, 34, 8); fs(g, W.team ? TEAM[C.grp[i]][1] : c[2], 3); g.beginPath(); g.roundRect(4, -6, 32 - Math.max(0, p.cd - 28), 12, 4); fs(g, '#e9e4d4', 3); g.restore(); mon(g, W.chr(i), x, y - 3, r * .62, p.f, { shadow: 0, t: W.t, hurt: p.hv });
      const n = p.l; for (let k = 0; k < Math.min(n, 5); k++) heart(g, x + (k - (Math.min(n, 5) - 1) / 2) * 15, y - r - 17, 5.5); if (n > 5) { g.font = '18px "Lilita One",sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(n, x + 40, y - r - 11); } if (W.me.includes(i)) ring(g, x, y, r * 1.45, 4, '#fff'); });
    st.b.forEach(b => { circ(g, b[0], b[1], 7); fs(g, b[5] ? '#ff9b3d' : '#fff', 3); });
  },
  taler(g, W) {
    const { st } = W; g.save(); g.beginPath(); g.rect(-300, -320, 600, 640); g.clip(); g.fillStyle = '#8fdcf7'; g.fillRect(-300, -320, 600, 640); g.fillStyle = '#fff'; for (const [x, y, s] of [[-190, -210, 1], [170, -180, 1.3], [30, -20, .8]]) { oval(g, x, y, 50 * s, 18 * s); g.fill(); circ(g, x - 14 * s, y - 14 * s, 20 * s); g.fill(); circ(g, x + 14 * s, y - 10 * s, 15 * s); g.fill(); }
    g.fillStyle = '#5cb9d8'; g.beginPath(); g.moveTo(-300, 320); g.quadraticCurveTo(-170, 40, -20, 250); g.quadraticCurveTo(120, 70, 300, 210); g.lineTo(300, 320); g.fill();
    LEDGE.forEach(([a, b, y], k) => { g.beginPath(); g.roundRect(a - (k ? 0 : 10), y, b - a + (k ? 0 : 20), k ? 24 : 70, k ? 10 : 0); fs(g, '#a8562b', 4); g.beginPath(); g.roundRect(a - (k ? 0 : 10), y, b - a + (k ? 0 : 20), 11, 5); fs(g, '#6fcf4f', 4); });
    st.c.forEach(([x, y], k) => { const w = Math.abs(Math.cos(W.t * .06 + k)); oval(g, x, y, 3 + 10 * w, 13); fs(g, '#ffd63d', 3); if (w > .5) { oval(g, x, y, 5 * w, 7); g.lineWidth = 2; g.strokeStyle = '#c98a00'; g.stroke(); } }); all(g, W, p => ({ shadow: 0 })); g.restore(); g.lineWidth = 5; g.strokeStyle = INK; g.strokeRect(-300, -320, 600, 640);
  },
  schlange(g, W) {
    const { st, C } = W; circ(g, 0, 0, st.R); fs(g, '#10153f', 0); g.save(); g.clip(); g.strokeStyle = 'rgba(120,140,255,.16)'; g.lineWidth = 2; g.beginPath(); for (let k = -300; k <= 300; k += 40) { g.moveTo(k, -300); g.lineTo(k, 300); g.moveTo(-300, k); g.lineTo(300, k); } g.stroke(); g.restore(); ring(g, 0, 0, st.R, 7, '#ff5c8d');
    g.lineCap = g.lineJoin = 'round'; st.p.forEach((p, i) => { const q = st.q[i]; if (q.length < 4) return; const c = W.team ? TEAM[C.grp[i]][1] : MON[W.chr(i)][1]; g.beginPath(); for (let k = 0; k < q.length; k += 2) g.lineTo(q[k], q[k + 1]); if (!p.out) g.lineTo(...W.pos(i)); for (const [w, s, a] of [[20, c, .3], [11, c, 1], [4, '#fff', .8]]) { g.globalAlpha = a; g.lineWidth = w; g.strokeStyle = s; g.stroke(); } g.globalAlpha = 1; }); st.p.forEach((_, i) => who(g, W, i, 17, { shadow: st.p[i].z ? 1 : 0 }));
  },
  kartoffel(g, W) {
    const { st, C } = W; podium(g, 294, '#f0c9a4', '#6b1f33', '#d98d6a'); C.G.posts.forEach(p => post(g, p, '#f6e3c4', '#a8705a')); const hot = st.u < 120 ? st.u % 14 < 7 : st.u % 40 < 12;
    all(g, W, (p, i) => i === st.h ? { lift: 34 } : {}); st.p.forEach((p, i) => { if (p.out) return; const [x, y] = W.pos(i); for (let k = 0; k < p.l; k++) heart(g, x + k * 15 - 7.5 * (p.l - 1), y + rad(C, i) + 17, 5.5); });
    const p = st.p[st.h]; if (p && !p.out) { const [x, y0] = W.pos(st.h), y = y0 - rad(C, st.h) - 22, s = 1 + (hot ? .14 : 0); ring(g, x, y0, rad(C, st.h) * 1.3, 5, hot ? '#ff3b2f' : '#fff'); oval(g, x, y, 21 * s, 16 * s, .3); fs(g, hot ? '#ff5b3b' : '#c98f4e', 4); g.fillStyle = INK; for (const [a, b] of [[-7, -3], [5, 4], [8, -5]]) { circ(g, x + a, y + b, 2); g.fill(); } g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; for (const k of [-8, 4]) { g.beginPath(); g.moveTo(x + k, y - 20); g.quadraticCurveTo(x + k + 6 * Math.sin(W.t * .1), y - 27, x + k + 2, y - 35); g.stroke(); } }
  },
  farbe(g, W) {
    const { st, C } = W; podium(g, 290, '#f4f2ea', '#3a3b55'); g.save(); circ(g, 0, 0, 287); g.clip(); st.g.forEach((v, k) => { if (v < 0) return; g.fillStyle = MON[W.chr(v)][1]; g.fillRect(k % PN * PC - 280 - .5, (k / PN | 0) * PC - 280 - .5, PC + 1, PC + 1); });
    g.fillStyle = 'rgba(255,255,255,.22)'; st.g.forEach((v, k) => { if (v >= 0 && k * 7 % 11 === 0) { circ(g, k % PN * PC - 270, (k / PN | 0) * PC - 272, 4); g.fill(); } }); g.restore(); all(g, W);
  },
  eis(g, W) {
    const { st } = W; circ(g, 0, 0, 300); fs(g, '#0f4a7c', 0); for (let k = 0; k < 5; k++) ring(g, 0, 0, 40 + (k * 60 + W.t * .3) % 260, 3, 'rgba(255,255,255,.08)');
    const hex = (x, y, r) => { g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + Math.sin(k / 6 * TAU) * r, y + Math.cos(k / 6 * TAU) * r); g.closePath(); };
    ICE.forEach(([x, y], k) => { const v = st.e[k]; if (v >= 46) return; const j = v ? Math.sin(W.t * .9 + k) * v * .04 : 0, r = 35 - (v > 34 ? (v - 34) * .7 : 0); hex(x + j, y + 9, r); fs(g, '#3f8fc4', 2.5); hex(x + j, y, r); fs(g, v > 22 ? '#a7cfe6' : v ? '#cfeaf7' : '#f3fcff', 2.5); if (v > 4) { g.beginPath(); g.moveTo(x - r * .5, y - 12); g.lineTo(x - 3, y - 2); g.lineTo(x + 5, y + 16); if (v > 20) { g.moveTo(x - 3, y - 2); g.lineTo(x + 19, y - 9); g.moveTo(x, y + 6); g.lineTo(x - 17, y + 13); } g.lineWidth = 2.5; g.strokeStyle = '#2d78ab'; g.stroke(); } }); all(g, W);
  },
  krone(g, W) {
    const { st, C } = W; podium(g, 294, '#c93f3f', '#5e1414', '#ffd63d'); circ(g, 0, 0, 58); g.lineWidth = 6; g.strokeStyle = '#ffd63d'; g.stroke(); C.G.posts.forEach(p => post(g, p, '#fff2cf', '#b98a2c')); all(g, W, (p, i) => i === st.h ? { lift: 26 } : {}); if (st.h < 0) crown(g, 0, Math.sin(W.t * .08) * 5, 22); else { const [x, y] = W.pos(st.h), r = rad(C, st.h); crown(g, x, y - r - 13, 17); ring(g, x, y, r * 1.3, 4, 'rgba(255,214,61,.9)'); }
  },
  schnee(g, W) {
    const { st, C } = W; podium(g, 294, '#f6fbff', '#7ea6c9'); g.fillStyle = 'rgba(130,170,210,.2)'; for (let k = 0; k < 14; k++) { oval(g, Math.cos(k * 2.4) * k * 19, Math.sin(k * 2.4) * k * 19, 26, 11); g.fill(); } C.G.posts.forEach(p => post(g, p, '#fff', '#b6d2ea')); all(g, W);
    st.p.forEach((p, i) => { if (p.fz > 0) { const [x, y] = W.pos(i), r = rad(C, i) * 1.25; g.beginPath(); g.roundRect(x - r, y - r, r * 2, r * 2.05, 9); g.fillStyle = 'rgba(120,205,255,.55)'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); } }); st.b.forEach(b => { g.fillStyle = 'rgba(12,10,40,.2)'; oval(g, b[0], b[1] + 14, 7, 4); g.fill(); circ(g, b[0], b[1], 8); fs(g, '#fff', 3); });
  },
  fussball(g, W) {
    const { st, C } = W, gw = C.G.gw(st); g.fillStyle = '#1b5a2c'; g.fillRect(-318, -FY2 - 22, 636, FY2 * 2 + 44); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#4fb35a' : '#5cc267'; g.fillRect(-FX2 + k * 73, -FY2, 73, FY2 * 2); }
    g.lineWidth = 5; g.strokeStyle = '#fff'; g.strokeRect(-FX2, -FY2, FX2 * 2, FY2 * 2); g.beginPath(); g.moveTo(0, -FY2); g.lineTo(0, FY2); g.stroke(); circ(g, 0, 0, 58); g.stroke(); for (const s of [0, 1]) { g.fillStyle = TEAM[s][1]; g.fillRect(s ? FX2 : -FX2 - 24, -gw, 24, gw * 2); g.strokeStyle = '#fff'; g.strokeRect(s ? FX2 : -FX2 - 24, -gw, 24, gw * 2); g.lineWidth = 5; }
    all(g, W); const [x, y] = st.b; g.fillStyle = 'rgba(12,10,40,.3)'; oval(g, x + 3, y + 12, 14, 7); g.fill(); circ(g, x, y, 14); fs(g, '#fff', 4); const a = (x + y) * .05; for (let k = 0; k < 3; k++) { circ(g, x + Math.cos(a + k * 2.1) * 8, y + Math.sin(a + k * 2.1) * 8, 3.6); g.fillStyle = INK; g.fill(); }
  },
  laser(g, W) {
    const { st } = W; podium(g, 294, '#e7c6f5', '#321045', '#ff7be0'); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + st.a * .3; circ(g, Math.cos(a) * 255, Math.sin(a) * 255, 8); g.fillStyle = (k + (W.t / 20 | 0)) % 2 ? '#fff' : '#ff9ae8'; g.fill(); }
    g.lineCap = 'round'; for (let k = 0; k < Math.max(2, st.n2); k++) { const a = st.a + k / Math.max(2, st.n2) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 40, Math.sin(a) * 40); g.lineTo(Math.cos(a) * 282, Math.sin(a) * 282); const w = st.t - st.h0 < 70; for (const [q, c] of w ? [[4, 'rgba(232,55,44,.45)']] : [[20, 'rgba(255,45,80,.35)'], [10, '#ff2d50'], [4, '#fff']]) { g.lineWidth = q; g.strokeStyle = c; g.stroke(); } } post(g, [0, 0, 42], '#7d3fa0', '#3d1657'); star(g, 0, -7, 20, st.a, '#ffd63d'); all(g, W);
  },
  sterne(g, W) {
    const { st, C } = W; podium(g, 294, '#7f86e8', '#1b1d52', '#a9aef7'); g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 26; k++) { circ(g, Math.cos(k * 2.4) * k * 10, Math.sin(k * 2.4) * k * 10, 2 + k % 3); g.fill(); }
    st.q.forEach(s => { const k = clamp(1 - s[2] / 85, .15, 1); if (s[3] === 2) { circ(g, s[0], s[1], 62); g.fillStyle = `rgba(232,55,44,${.12 + k * .3})`; g.fill(); ring(g, s[0], s[1], 62 * k, 4, '#e8372c'); } else { g.fillStyle = 'rgba(12,10,40,.35)'; oval(g, s[0], s[1] + 8, 20 * k, 10 * k); g.fill(); } }); all(g, W);
    st.q.forEach(s => { const y = s[1] - Math.max(0, s[2]) * 4.5; if (s[2] < -90 && s[2] % 12 > -6) return; if (s[3] === 2) { circ(g, s[0], y, 18); fs(g, '#2a2740', 4); circ(g, s[0] - 6, y - 6, 4); g.fillStyle = '#fff'; g.fill(); circ(g, s[0] + 12, y - 19, 5); fs(g, W.t % 8 < 4 ? '#ffd63d' : '#ff5b3b', 2); } else star(g, s[0], y, s[3] ? 23 : 18, W.t * .05, s[3] ? '#ffd63d' : '#fff'); });
  }
};
function scene(g, W, w, h, cx, cy, sc, shake = 0) { // ganze Fläche füllen, dann Arena
  const c = W.C.G.col; g.fillStyle = c; g.fillRect(0, 0, w, h); g.save(); g.translate(cx, cy); g.fillStyle = 'rgba(255,255,255,.07)'; const L = H(w, h); for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(0, 0); const a = k / 12 * TAU + (CALM ? 0 : W.t * .0008); g.arc(0, 0, L, a, a + TAU / 24); g.fill(); }
  g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); g.scale(sc, sc); DRAW[W.C.gid](g, W); drawFx(g, W.fx); g.restore();
  if (W.C.mod === 'fog') { g.save(); g.beginPath(); g.rect(0, 0, w, h); for (const i of W.me) { const [x, y] = W.pos(i), r = 105 * sc; g.moveTo(cx + x * sc + r, cy + y * sc); g.arc(cx + x * sc, cy + y * sc, r, 0, TAU, true); } g.fillStyle = 'rgba(8,6,30,.93)'; if (W.me.length) g.fill(); g.restore(); }
}
/* Vorschaubild: das echte Minispiel, kurz angespielt */
const pics = {};
function pic(id) {
  if (pics[id]) return pics[id]; const C = makeC(id, GAMES[id].two ? [0, 1, 0, 1] : [0, 1, 2, 3], true), st = newState(C, 77); for (let k = 0; k < 330; k++) { st.p.forEach((p, i) => p.i = botInput(st, C, i)); step(st, C); }
  const k = document.createElement('canvas'); k.width = 480; k.height = 384; scene(k.getContext('2d'), { st, C, t: 20, pos: i => [st.p[i].x, st.p[i].y], chr: i => [0, 1, 5, 2][i], team: GAMES[id].two, me: [], fx: [] }, 480, 384, 240, 190, .74); return pics[id] = k.toDataURL('image/jpeg', .85);
}
/* ---- Funken ---- */
const FX = [];
function burst(x, y, c, n = 12, v = 170) { for (let k = 0; k < n && FX.length < 220; k++) { const a = Math.random() * TAU, s = v * (.3 + Math.random()); FX.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: .55, m: .55, c, r: 3 + Math.random() * 5 }); } }
const wave = (x, y, c, r) => FX.push({ x, y, l: .35, m: .35, c, w: r }), word = (x, y, s, c = '#fff') => FX.push({ x, y, l: .9, m: .9, c, s });
function drawFx(g, F) { for (const f of F) { const k = f.l / f.m; g.globalAlpha = Math.min(1, k * 1.6); if (f.s) { g.font = '30px "Lilita One",sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = INK; g.lineJoin = 'round'; g.strokeText(f.s, f.x, f.y - (1 - k) * 34); g.fillStyle = f.c; g.fillText(f.s, f.x, f.y - (1 - k) * 34); } else if (f.w) ring(g, f.x, f.y, f.w * (1.1 - k), 7 * k, f.c); else { circ(g, f.x, f.y, f.r * k); g.fillStyle = f.c; g.fill(); } } g.globalAlpha = 1; }
function moveFx(dt) { for (let k = FX.length - 1; k >= 0; k--) { const f = FX[k]; f.l -= dt; if (f.l <= 0) FX.splice(k, 1); else if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= .95; f.vy *= .95; } } }

/* ---- Rummelplatz hinter dem Menü ---- */
function fair(g, w, h, t) {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#1597b0'); s.addColorStop(1, '#8fe3dc'); g.fillStyle = s; g.fillRect(0, 0, w, h); const T = $('.menu h1'), B = $('.menu .box'), y0 = T ? T.getBoundingClientRect().bottom : h * .1, y1 = B ? B.getBoundingClientRect().top : h * .7, u = B ? clamp(Math.min((y1 - y0) / 330, w / 475), .35, 1.6) : Math.min(w, h * 1.1, 900) / 600, by = B ? y1 - 108 * u : h * .5;
  g.save(); g.translate(w / 2, by); g.scale(u, u); circ(g, 205, -215, 44); fs(g, '#ffe27a', 0); g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, k] of [[-230, -190, 1], [120, -245, .7], [330, -130, 1.1], [-420, -120, 1.2]]) { oval(g, x, y, 58 * k, 17 * k); g.fill(); circ(g, x - 12 * k, y - 14 * k, 21 * k); g.fill(); circ(g, x + 16 * k, y - 9 * k, 16 * k); g.fill(); }
  g.save(); g.translate(-215, -70); g.strokeStyle = '#0f6f86'; g.lineWidth = 7; g.beginPath(); g.moveTo(-50, 120); g.lineTo(0, 0); g.lineTo(50, 120); g.stroke(); const a = CALM ? .2 : t * .15; ring(g, 0, 0, 92, 7, '#0f6f86'); for (let k = 0; k < 8; k++) { const q = a + k / 8 * TAU, x = Math.cos(q) * 92, y = Math.sin(q) * 92; g.beginPath(); g.moveTo(0, 0); g.lineTo(x, y); g.lineWidth = 3; g.strokeStyle = '#0f6f86'; g.stroke(); g.beginPath(); g.arc(x, y + 6, 15, 0, Math.PI); g.closePath(); fs(g, MON[k % 6][1], 3); } g.restore();
  g.fillStyle = '#3fae8f'; g.beginPath(); g.moveTo(-2000, 60); g.quadraticCurveTo(-300, -10, 0, 45); g.quadraticCurveTo(300, 0, 2000, 60); g.lineTo(2000, 2000); g.lineTo(-2000, 2000); g.fill();
  const top = [0, -165]; for (let k = 0; k < 8; k++) { const a = -150 + k * 37.5; g.beginPath(); g.moveTo(...top); g.quadraticCurveTo(a * .55, -100, a, -50); g.lineTo(a + 37.5, -50); g.quadraticCurveTo((a + 37.5) * .55, -100, ...top); g.fillStyle = k % 2 ? '#fff' : '#e8372c'; g.fill(); g.fillRect(a * .9, -50, 34.5, 115); g.beginPath(); g.arc(a + 18.75, -50, 18.75, 0, Math.PI); g.fillStyle = k % 2 ? '#e8372c' : '#ffcf33'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); }
  g.fillStyle = 'rgba(28,23,71,.22)'; g.beginPath(); g.moveTo(...top); g.quadraticCurveTo(82, -100, 150, -50); g.lineTo(135, -50); g.lineTo(137, 65); g.lineTo(65, 65); g.lineTo(70, -50); g.fill(); g.beginPath(); g.moveTo(-34, 65); g.quadraticCurveTo(-30, -14, 0, -26); g.quadraticCurveTo(30, -14, 34, 65); fs(g, '#4a1030', 4);
  g.beginPath(); g.moveTo(0, -165); g.lineTo(0, -200); g.lineWidth = 5; g.stroke(); const fl = CALM ? 0 : Math.sin(t * 4) * 5; g.beginPath(); g.moveTo(0, -200); g.quadraticCurveTo(18, -204 + fl, 40, -190 + fl); g.lineTo(0, -178); fs(g, '#ffcf33', 3);
  for (let k = 0; k < 6; k++) { const j = CALM ? 0 : Math.abs(Math.sin(t * 2.6 + k * 1.1)); mon(g, k, -200 + k * 80, 66 + (k % 2) * 12, 31, Math.PI / 2 + Math.sin(t + k) * .8, { z: j * .7, t: t * 60 }); }
  g.restore();
}
/* ---- Töne ---- */
const SND = {
  on: true, a: null, wake() { try { this.a = this.a || new (window.AudioContext || window.webkitAudioContext)(); if (this.a.state === 'suspended') this.a.resume().catch(() => { }); } catch (e) { } },
  tone(f, t, w = 'square', v = .06, to = f, at = 0) { const a = this.a; if (!a || !this.on) return; const o = a.createOscillator(), q = a.createGain(), s = a.currentTime + at; o.type = w; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t); q.gain.setValueAtTime(v, s); q.gain.exponentialRampToValueAtTime(.001, s + t); o.connect(q).connect(a.destination); o.start(s); o.stop(s + t + .02); },
  noise(t, v = .15, f = 900) { const a = this.a; if (!a || !this.on) return; if (!this.b) { this.b = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = this.b.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; } const s = a.createBufferSource(), l = a.createBiquadFilter(), q = a.createGain(); s.buffer = this.b; l.type = 'lowpass'; l.frequency.value = f; q.gain.setValueAtTime(v, a.currentTime); q.gain.exponentialRampToValueAtTime(.001, a.currentTime + t); s.connect(l).connect(q).connect(a.destination); s.start(); s.stop(a.currentTime + t); },
  play(k) {
    const T = (...a) => this.tone(...a), N = (...a) => this.noise(...a); ({ dash: () => N(.12, .08, 1500), jump: () => T(280, .13, 'square', .035, 620), hit: () => N(.07, .12, 500), bam: () => { N(.16, .22, 700); T(170, .16, 'triangle', .2, 60); }, shot: () => T(420, .1, 'square', .05, 110), throw: () => N(.08, .06, 2500), puff: () => N(.15, .16, 1400), boom: () => { N(.45, .3, 480); T(120, .4, 'triangle', .25, 32); }, coin: () => { T(880, .06); T(1320, .12, 'square', .05, 1320, .06); }, gold: () => [880, 1100, 1320, 1760].forEach((f, i) => T(f, .1, 'square', .05, f, i * .06)), pass: () => T(500, .12, 'sawtooth', .06, 250), crown: () => [660, 880, 1100].forEach((f, i) => T(f, .09, 'triangle', .12, f, i * .06)), splat: () => { N(.25, .22, 600); T(300, .2, 'sine', .15, 70); }, kick: () => { T(200, .1, 'triangle', .2, 80); N(.05, .1, 1800); }, goal: () => [523, 659, 784, 1046].forEach((f, i) => T(f, .16, 'square', .06, f, i * .09)), warn: () => { T(740, .1); T(740, .1, 'square', .06, 740, .15); }, out: () => T(520, .4, 'sawtooth', .06, 90), heat: () => { T(440, .12); T(660, .2, 'square', .06, 660, .13); }, ot: () => { T(660, .12); T(440, .2, 'square', .06, 440, .13); }, end: () => { N(.3, .1, 3000); T(784, .5, 'triangle', .14); }, tick: () => T(440, .1, 'square', .06), los: () => T(880, .3, 'square', .07), win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => T(f, .2, 'square', .06, f, i * .13)), click: () => T(600, .04, 'square', .03) }[k] || (() => { }))();
  }
};
