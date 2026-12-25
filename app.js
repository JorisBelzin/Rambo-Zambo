'use strict';
/* Ablauf, Räume, Eingabe und Bildschirme.
   Online: Der Gastgeber rechnet verbindlich und schickt seinen Spielstand als "presence" des Raums,
   die anderen schicken ihre Eingaben, rechnen sofort selbst voraus und gleichen laufend ab. */
const PTS = [10, 7, 5, 3, 2, 1], BOTN = ['Robo', 'Blechi', 'Pixel', 'Turbo', 'Zisch', 'Nuss'];
const MODES = {
  ffa: ['Jeder gegen jeden', '3 Minispiele, Punkte nach Platz.'], team: ['Teams', '2 gegen 2 oder 3 gegen 3, 3 Minispiele.'],
  cup: ['Turnier', '4, 6 oder 9 Minispiele hintereinander.'], ko: ['K. o.', 'Nach jeder Runde fliegt der Letzte raus.'],
  boss: ['Einer gegen alle', 'Jeder ist einmal der große Boss.'], chaos: ['Chaos', '5 Minispiele mit verrückten Sonderregeln.'],
  vote: ['Abstimmung', '5 Minispiele, ihr wählt vor jedem.'], free: ['Freies Spiel', 'Such dir ein Minispiel aus.']
};
const mem = { get(k) { try { return localStorage.getItem('remmi.' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('remmi.' + k, v); } catch (e) { } } };
const A = { view: 'menu', name: mem.get('name') || '', c: clamp(+mem.get('c') || 0, 0, 5), msg: '', sub: '', ask: 0, R: null, C: null, st: null, id: 'a', host: false, off: true, duo: false, room: null, vote: null, rid: 0, seq: 0, pend: [], q: {}, ev: 0, acc: 0, t: 0, due: 0, err: [], shake: 0, rounds: 4, size: 2, seenHost: 0, snap: null };
let LOB = null;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), now = () => performance.now();
const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 12);
const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0], mine = () => A.duo ? ['a', 'b'] : [A.id], slots = () => A.R && A.R.ro ? mine().map(id => A.R.ro.findIndex(r => r.id === id)) : [];

/* ==== Räume ==== */
const newRoom = () => ({ ep: 1, ph: 'lobby', pl: [], mode: '', rd: 0, rn: 0, rid: A.rid, ro: null, pts: {}, res: null, fin: null, vt: null, ko: null });
function freeChar(w, not) { const u = A.R.pl.filter(p => p.id !== not).map(p => p.c); return u.includes(w) || !(w >= 0 && w < 6) ? [0, 1, 2, 3, 4, 5].find(c => !u.includes(c)) : w; }
function addBot() { const R = A.R; if (R.pl.length < 6) R.pl.push({ id: 'b' + (Math.random() * 1e6 | 0), n: BOTN.find(n => !R.pl.some(p => p.n === n)) || 'Bot', c: freeChar(Math.random() * 6 | 0), b: 1 }); }
function local(duo) { Object.assign(A, { view: 'room', off: true, host: true, duo, id: 'a', R: newRoom(), room: null }); A.R.pl.push({ id: 'a', n: duo ? A.name || 'Spieler 1' : A.name || 'Du', c: A.c, b: 0 }); if (duo) A.R.pl.push({ id: 'b', n: 'Spieler 2', c: freeChar(A.c + 1), b: 0 }); else for (let k = 0; k < 3; k++) addBot(); ui(); }
async function online(code) {
  const create = !code; code = code || [...Array(5)].map(() => pick('abcdefghjkmnpqrstuvwxyz')).join(''); A.view = 'wait'; A.msg = ''; ui();
  try {
    const room = await LOB.join('r-' + code); if (A.view !== 'wait') { room.leave().catch(() => { }); return; } let me; for (let k = 0; k < 60 && !(me = room.peers().find(p => p.sameTab)); k++) await new Promise(r => setTimeout(r, 100)); if (A.view !== 'wait' || !me) { room.leave().catch(() => { }); if (!me) throw 0; return; }
    Object.assign(A, { room, code, id: me.peer, off: false, duo: false, host: create, q: {}, seenHost: now(), snap: null, hp: null }); sendMe();
    if (create) { A.R = newRoom(); A.R.pl.push({ id: A.id, n: A.name, c: A.c, b: 0 }); A.view = 'room'; share(); } ui();
  } catch (e) { A.view = 'menu'; A.msg = 'Der Raum ist gerade nicht erreichbar. Versuch es gleich nochmal.'; ui(); }
}
function put(o) { if (A.room) A.room.presence(o).catch(() => { }); }
const sendMe = () => put({ me: { n: A.name, c: A.c, v: A.vote } });
function share() { if (!A.host || A.off) return; put({ h: { R: A.R } }); const R = A.R; LOB.presence({ open: { c: A.code, n: A.name, k: R.pl.filter(p => !p.b).length, p: R.ph !== 'lobby' ? 1 : 0 } }).catch(() => { }); }
function leave(msg = '') { if (A.room) { A.room.leave().catch(() => { }); LOB && LOB.presence({ open: null }).catch(() => { }); } Object.assign(A, { view: 'menu', R: null, C: null, st: null, room: null, host: false, off: true, duo: false, id: 'a', sub: '', msg, ask: 0, vote: null, snap: null }); ui(); }
const rooms = () => LOB ? LOB.peers().filter(p => !p.sameTab && p.presence.open && /^[a-z]{5}$/.test(p.presence.open.c)).map(p => p.presence.open) : [];
/* wird in jedem Bild aufgerufen und liest nur, was sich geändert hat */
function net() {
  if (!A.room) return; const P = A.room.peers(), t = now();
  if (A.host) {
    const R = A.R; let ch = 0;
    const rival = P.find(p => !p.sameTab && p.presence.h && p.presence.h.R && (p.presence.h.R.ep > R.ep || p.presence.h.R.ep === R.ep && p.peer < A.id)); if (rival) { A.host = false; put({ h: null, s: null }); LOB.presence({ open: null }).catch(() => { }); return; }
    for (const p of P) {
      const m = p.presence.me; if (p.sameTab || !m || p.kind !== 'viewer') continue; let e = R.pl.find(x => x.id === p.peer); const n = clean(m.n) || 'Gast';
      if (!e) { if (R.pl.length >= 6) { const b = R.pl.findIndex(x => x.b); if (b < 0 || R.ph !== 'lobby') continue; R.pl.splice(b, 1); } R.pl.push(e = { id: p.peer, n, c: 0, b: 0 }); e.c = freeChar(m.c, e.id); e.w = m.c; ch = 1; SND.play('coin'); }
      if (e.n !== n) { e.n = n; ch = 1; } if (e.w !== m.c) { e.w = m.c; const c = freeChar(m.c, e.id); if (R.ph === 'lobby' && c === m.c) { e.c = c; ch = 1; } } e.gone = 0;
      if (R.ph === 'vote' && Array.isArray(m.v) && m.v[0] === R.rd && m.v[1] >= 0 && m.v[1] < 3 && e.v !== m.v[1]) { e.v = m.v[1]; ch = 1; }
      const i = p.presence.i, q = A.q[p.peer] || (A.q[p.peer] = { r: 0, last: 0, ack: 0, l: [], cur: 0 });
      if (Array.isArray(i) && i[0] === R.rid && typeof i[2] === 'string') { if (q.r !== R.rid) Object.assign(q, { r: R.rid, last: 0, ack: 0, l: [], cur: 0 }); const s = i[2].slice(-24), L = i[1] | 0; for (let k = 0; k < s.length; k++) { const n = L - s.length + 1 + k; if (n > q.last) { let c = s.charCodeAt(k) - 35; if (c > 57) c--; if (c >= 0 && c < 82) q.l.push([n, c]); q.last = n; } } while (q.l.length > 9) q.l.shift(); }
    }
    R.pl = R.pl.filter(e => { if (e.b || e.id === A.id || P.some(p => p.peer === e.id)) return true; e.gone = e.gone || t; if (t - e.gone < 4000) return true; ch = 1; return false; });
    if (ch) { share(); ui(); }
  } else {
    let h = null; for (const p of P) { const x = p.presence.h; if (x && x.R && Array.isArray(x.R.pl) && (!h || x.R.ep > h.presence.h.R.ep || x.R.ep === h.presence.h.R.ep && p.peer < h.peer)) h = p; }
    if (h) { A.seenHost = t; if (A.hp !== h.presence.h) { A.hp = h.presence.h; const o = A.R; A.R = JSON.parse(JSON.stringify(A.hp.R)); A.view = 'room'; A.hostId = h.peer; if (!o || o.ph !== A.R.ph) phase(A.R.ph); prep(); ui(); } const s = h.presence.s; if (s && s !== A.snap) { A.snap = s; try { snap(s); } catch (e) { } } }
    else if (t - A.seenHost > 3500) { const R = A.R, cand = R && R.pl.find(p => !p.b && p.id !== A.hostId && P.some(q => q.peer === p.id)); if (cand && cand.id === A.id) { R.ep++; R.ph = 'lobby'; R.ro = null; R.pl = R.pl.filter(p => p.id !== A.hostId); A.host = true; A.st = null; A.msg = 'Der Gastgeber ist weg, du übernimmst den Raum.'; share(); ui(); } else if (t - A.seenHost > 9000) leave('Der Raum wurde geschlossen.'); }
  }
}
function snap(s) { // Klient: verbindlichen Stand übernehmen, eigene noch unbestätigte Eingaben nachspielen
  if (!A.st || s.r !== A.rid) return; const old = A.st, me = slots()[0], n = openSt(s.s, A.C); if (n.p.length !== A.C.n) return; const ack = me >= 0 ? s.a[me] || 0 : 0; A.pend = A.pend.filter(p => p[0] > ack);
  if (me >= 0) for (const [, c] of A.pend) { n.p[me].i = c; step(n, A.C); } A.st = n; n.p.forEach((p, i) => { const o = old.p[i], e = A.err[i] || [0, 0], x = o.x + e[0] - p.x, y = o.y + e[1] - p.y; A.err[i] = H(x, y) > 130 ? [0, 0] : [x, y]; });
}
/* ==== Spielablauf (nur Gastgeber) ==== */
function setPh(ph, ms) { A.R.ph = ph; A.due = ms ? now() + ms : 0; phase(ph); share(); ui(); }
function phase(ph) { if (ph === 'final') SND.play('win'); else if (ph === 'intro' || ph === 'vote') SND.play('heat'); }
function start(mode, gid) {
  const R = A.R; if (mode === 'team') { const z = R.pl.length > 4 ? 3 : A.size; while (R.pl.length < z * 2) addBot(); } while (R.pl.length < 2) addBot();
  Object.assign(R, { mode, rd: 0, pts: {}, res: null, fin: null, ko: mode === 'ko' ? R.pl.map(p => p.id) : null, tm: null }); A.names = {};
  R.rn = { ffa: 3, team: 3, cup: A.rounds, ko: 99, boss: R.pl.length, chaos: 5, vote: 5, free: 1 }[mode]; if (mode === 'team') { R.tm = {}; const hum = shuf(R.pl.filter(p => !p.b)).concat(R.pl.filter(p => p.b)); hum.forEach((p, i) => R.tm[p.id] = i % 2); }
  A.order = shuf(R.pl.map(p => p.id)); A.list = gid ? [gid] : shuf(mode === 'boss' ? [...BOSSY, ...BOSSY] : IDS.filter(k => mode !== 'ko' || !GAMES[k].two)); if (mode === 'boss') A.list = [...shuf([...BOSSY]), ...shuf([...BOSSY])]; next();
}
function next() { const R = A.R; R.rd++; if (R.mode === 'vote') { R.vt = shuf(IDS.filter(k => k !== R.gid)).slice(0, 3); R.pl.forEach(p => p.v = p.b ? Math.random() * 3 | 0 : -1); A.vote = null; setPh('vote', 12000); } else begin(A.list[(R.rd - 1) % A.list.length]); }
function begin(gid) {
  const R = A.R, G = GAMES[gid]; let pl = R.pl.filter(p => !R.ko || R.ko.includes(p.id)); if (pl.length < 2 && R.ko) return finish(); while (R.pl.length < 2) { addBot(); pl = R.pl; }
  let ro = pl.map((p, i) => ({ id: p.id, n: p.n, c: p.c, g: i })); R.gid = gid; R.mod = ''; R.boss = -1;
  if (R.mode === 'team') ro.forEach(r => { if (R.tm[r.id] === undefined) R.tm[r.id] = ro.filter(q => R.tm[q.id] === 0).length > ro.filter(q => R.tm[q.id] === 1).length ? 1 : 0; r.g = R.tm[r.id]; }); else if (G.two) { shuf(ro).forEach((r, i) => r.g = i % 2); }
  if ((G.two || R.mode === 'team') && ro.length < 6) { const d = ro.filter(r => r.g === 0).length - ro.filter(r => r.g === 1).length; if (d) ro.push({ id: 'x', n: 'Aushilfe', c: [0, 1, 2, 3, 4, 5].find(c => !ro.some(r => r.c === c)), g: d > 0 ? 1 : 0 }); }
  if (R.mode === 'boss') { const b = A.order[(R.rd - 1) % A.order.length]; R.boss = Math.max(0, ro.findIndex(r => r.id === b)); ro.forEach((r, i) => r.g = i === R.boss ? 1 : 0); }
  if (G.two || R.mode === 'team') { const a = ro.filter(r => !r.g), b = ro.filter(r => r.g); ro = []; while (a.length || b.length) { if (a.length) ro.push(a.shift()); if (b.length) ro.push(b.shift()); } }
  if (R.mode === 'chaos') R.mod = pick(Object.keys(MODS).filter(k => MODS[k][2](G)));
  R.ro = ro; R.rid++; R.seed = Math.random() * 2e9 | 0; R.res = null; R.vt = null; setPh('intro', R.mod || R.boss >= 0 ? 11000 : 9000); prep();
}
function prep() { const R = A.R; if (!R.ro || !GAMES[R.gid] || A.rid === R.rid && A.st) return; if (!['intro', 'play'].includes(R.ph)) return; A.rid = R.rid; A.C = makeC(R.gid, R.ro.map(r => r.g), A.host, MODS[R.mod] ? R.mod : '', R.boss); A.st = newState(A.C, R.seed); Object.assign(A, { ev: 0, acc: 0, seq: 0, pend: [], err: [], cnt: 0 }); FX.length = 0; }
function endRound() {
  const R = A.R, rk = ranks(A.st, A.C); R.out = [];
  R.res = R.ro.map((r, i) => { const win = rk[i] === 1, tie = !rk.some(k => k > 1); let a = R.mode === 'boss' ? (win && !tie ? (i === R.boss ? 3 : 1) : 0) : R.mode === 'team' ? (win ? 1 : 0) : R.ko ? 0 : PTS[rk[i] - 1]; if (r.id !== 'x') R.pts[r.id] = (R.pts[r.id] || 0) + a; A.names[r.id] = r; return { i, k: rk[i], a, s: A.C.G.two ? A.st.sc[r.g] + ' Tore' : A.C.G.surv ? (A.st.ht > 1 ? A.st.ht + ' Durchgänge' : '') : String(A.C.G.show(A.st.p[i])) }; }).filter(r => R.ro[r.i].id !== 'x').sort((a, b) => a.k - b.k);
  if (R.ko) { const w = Math.max(...rk); if (w > 1) R.out = R.ro.filter((r, i) => rk[i] === w).map(r => r.id); R.ko = R.ko.filter(id => !R.out.includes(id)); A.kos = [...R.out, ...(R.rd > 1 ? A.kos : [])]; }
  if (R.mode === 'free') finish(); else setPh('result', 9000);
}
function after() { const R = A.R; if (R.ko ? R.ko.length > 1 : R.rd < R.rn) next(); else finish(); }
function finish() {
  const R = A.R; let F;
  if (R.mode === 'team') { const p = [0, 1].map(g => { const id = Object.keys(R.tm).find(k => R.tm[k] === g); return R.pts[id] || 0; }); F = [0, 1].map(g => ({ t: g, n: TEAM[g][0], p: p[g] })); }
  else if (R.ko) F = [...R.ko, ...A.kos.filter(id => !R.ko.includes(id))].map((id, i) => ({ id, n: A.names[id] ? A.names[id].n : '?', c: A.names[id] ? A.names[id].c : 0, p: -i }));
  else if (R.mode === 'free') F = R.res.map(r => { const q = R.ro[r.i]; return { id: q.id, n: q.n, c: q.c, p: -r.k, s: r.s }; });
  else F = Object.keys(R.pts).map(id => ({ id, n: A.names[id].n, c: A.names[id].c, p: R.pts[id] }));
  F.sort((a, b) => b.p - a.p); F.forEach(f => f.k = 1 + F.filter(x => x.p > f.p).length); R.fin = F; R.res = null; setPh('final');
}
function hostClock() {
  const R = A.R; if (!A.host || !R) return; if (R.ph === 'play') { if (A.st.ov && A.st.t > A.st.ov + 85) { put({ s: null }); endRound(); } return; }
  if (R.ph === 'vote' && R.pl.every(p => p.v >= 0) && A.due - now() > 1200) A.due = now() + 1200;
  if (A.due && now() > A.due) { A.due = 0; if (R.ph === 'intro') setPh('play'); else if (R.ph === 'result') after(); else if (R.ph === 'vote') { const n = [0, 0, 0]; R.pl.forEach(p => p.v >= 0 && n[p.v]++); const m = Math.max(...n); begin(R.vt[pick([0, 1, 2].filter(k => n[k] === m))]); } }
}
/* ==== Takt ==== */
let lastT = now();
function pump() { const t = now(), dt = Math.min(.25, (t - lastT) / 1000); lastT = t; net(); hostClock(); if (A.R && A.R.ph === 'play' && A.st && !A.stop) { A.acc += dt; let k = 0; while (A.acc >= DT && k++ < 16) { A.acc -= DT; tick(); } if (k > 15) A.acc = 0; events(); } }
function tick() {
  const st = A.st, C = A.C, me = slots();
  if (A.host) {
    const ack = []; A.R.ro.forEach((r, i) => { const L = me.indexOf(i), q = A.q[r.id]; let c; if (L >= 0) c = readIn(L); else if (!A.off && r.id !== 'x' && A.R.pl.some(p => p.id === r.id && !p.b && !p.gone)) { if (q && q.r === A.rid) { const e = q.l.shift(); if (e) { q.ack = e[0]; q.cur = e[1]; } if (q.l.length > 5) { const f = q.l.shift(); q.ack = f[0]; q.cur = f[1] | 0; } ack[i] = q.ack; c = q.cur; } else c = 0; } else c = botInput(st, C, i); st.p[i].i = c; });
    step(st, C); if (!A.off && ++A.t % 3 === 0) put({ s: { r: A.rid, a: C.grp.map((_, i) => ack[i] || 0), s: packSt(st, C) } });
  } else { if (me[0] >= 0) { const c = readIn(0); A.seq++; A.pend.push([A.seq, c]); if (A.pend.length > 45) A.pend.shift(); st.p[me[0]].i = c; if (A.seq % 2 === 0) put({ i: [A.rid, A.seq, A.pend.slice(-20).map(p => String.fromCharCode(p[1] + 35 + (p[1] >= 57 ? 1 : 0))).join('')] }); } step(st, C); }
  for (const e of A.err) if (e) { e[0] *= .86; e[1] *= .86; }
}
function events() {
  const st = A.st; if (st.t <= 0) { const n = Math.ceil(-st.t / 60); if (n && n !== A.cnt) { A.cnt = n; big(n, 900); SND.play('tick'); } } else if (A.cnt) { A.cnt = 0; big('Los!', 700); SND.play('los'); }
  for (const [n, , k, x, y, i] of st.ev) {
    if (n <= A.ev) continue; A.ev = n; SND.play(k); const c = i >= 0 && A.R.ro[i] ? MON[A.R.ro[i].c][1] : '#fff';
    if (k === 'boom') { burst(x, y, '#ff9b3d', 18, 230); wave(x, y, '#fff', 75); A.shake = 9; } else if (k === 'bam') { word(x, y - 12, pick(['BAM!', 'RUMMS!', 'ZACK!']), '#ffcf33'); burst(x, y, '#fff'); A.shake = 5; } else if (k === 'hit') burst(x, y, '#fff', 5, 110); else if (k === 'dash') burst(x, y, 'rgba(255,255,255,.8)', 5, 90); else if (k === 'coin') word(x, y - 8, '+1', '#ffcf33'); else if (k === 'gold') { word(x, y - 8, '+3', '#ffcf33'); burst(x, y, '#ffcf33'); } else if (k === 'puff') burst(x, y, '#fff', 10, 130); else if (k === 'splat') { burst(x, y, c, 22, 260); wave(x, y, c, 80); } else if (k === 'out') { burst(x, y, c, 16, 200); if (A.R.ro[i]) word(clamp(x, -210, 210), clamp(y, -220, 250), A.R.ro[i].n + ' ist raus!'); } else if (k === 'pass' || k === 'crown') wave(x, y, '#ffcf33', 60);
    else if (k === 'goal') { big('Tor!', 1000); burst(x * .95, y, TEAM[i] ? TEAM[i][1] : '#fff', 34, 320); A.shake = 8; } else if (k === 'heat') big('Durchgang ' + i, 1000); else if (k === 'ot') big('Verlängerung!', 1200); else if (k === 'warn') big('Achtung!', 600); else if (k === 'end') big('Schluss!', 1300);
  }
}
let bigT; function big(s, ms) { $('#big').textContent = s; clearTimeout(bigT); bigT = setTimeout(() => $('#big').textContent = '', ms); }
/* ==== Eingabe ==== */
const KEY = {}, SETS = [['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space'], ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']], TOUCH = [{}, {}]; let touchy = matchMedia('(pointer:coarse)').matches;
function readIn(L) { let x = 0, y = 0, a = 0; SETS.forEach((s, k) => { if (A.duo && k !== L) return; x += (KEY[s[3]] ? 1 : 0) - (KEY[s[2]] ? 1 : 0); y += (KEY[s[1]] ? 1 : 0) - (KEY[s[0]] ? 1 : 0); if (KEY[s[4]]) a = 1; }); const t = TOUCH[A.duo ? L : 0]; if (t.id !== undefined) { x = t.x; y = t.y; } if (t.b !== undefined) a = 1; return enc(x, y, a); }
const playing = () => A.R && A.R.ph === 'play' && A.view === 'room' && !A.ask;
addEventListener('keydown', e => { SND.wake(); if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') e.target.blur(); return; } if (playing()) { KEY[e.code] = 1; if (/^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault(); } });
addEventListener('keyup', e => { KEY[e.code] = 0; }); addEventListener('blur', () => { for (const k in KEY) KEY[k] = 0; for (const t of TOUCH) t.id = t.b = undefined; });
const lay = () => { const W = innerWidth, Hh = innerHeight, tall = Hh > W * 1.05, top = Hh < 520 ? 8 : 84, bot = touchy && tall && !A.duo ? Math.min(210, Hh * .26) : 10, s = Math.min(W - 8, Hh - top - bot, A.duo && touchy && tall ? Hh * .5 : 1e4) / 640; return { W, Hh, s, x: W / 2, y: A.duo && touchy && tall ? Hh / 2 : top + (Hh - top - bot) / 2 }; };
/* zu zweit am Handy: untere Hälfte Spieler 1, obere Hälfte Spieler 2 (sitzt gegenüber) */
const btnPos = k => { const m = 74, W = innerWidth, Hh = innerHeight; return k ? [m, m + 40] : [W - m, Hh - m - 18]; };
cv.addEventListener('pointerdown', e => { SND.wake(); if (e.pointerType === 'mouse' || !playing()) return; touchy = true; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } const k = A.duo && e.clientY < innerHeight / 2 ? 1 : 0, t = TOUCH[k], right = e.clientX > innerWidth * .56; if (k ? e.clientX < innerWidth * .44 : right) t.b = e.pointerId; else { t.id = e.pointerId; t.ox = e.clientX; t.oy = e.clientY; t.x = t.y = 0; } });
cv.addEventListener('pointermove', e => { for (const t of TOUCH) if (t.id === e.pointerId) { let dx = e.clientX - t.ox, dy = e.clientY - t.oy; const d = H(dx, dy); if (d > 52) { t.ox += dx * (1 - 52 / d); t.oy += dy * (1 - 52 / d); dx *= 52 / d; dy *= 52 / d; } t.x = dx / 42; t.y = dy / 42; } });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { for (const t of TOUCH) { if (t.id === e.pointerId) t.id = undefined; if (t.b === e.pointerId) t.b = undefined; } }); addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
function pads(g) { if (!touchy || !playing()) return; for (let k = 0; k < (A.duo ? 2 : 1); k++) { const t = TOUCH[k], [bx, by] = btnPos(k), sx = t.id !== undefined ? t.ox : k ? innerWidth - 92 : 92, sy = t.id !== undefined ? t.oy : k ? Math.max(by, 172) : by; g.globalAlpha = .8; circ(g, sx, sy, 52); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); circ(g, sx + (t.id !== undefined ? t.x * 42 : 0), sy + (t.id !== undefined ? t.y * 42 : 0), 23); fs(g, '#fff', 3); circ(g, bx, by, t.b !== undefined ? 44 : 49); fs(g, '#e8372c', 4); g.globalAlpha = 1; g.save(); g.translate(bx, by); if (k) g.rotate(Math.PI); g.font = '17px "Lilita One",sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(A.C.G.act, 0, 1, 86); g.restore(); g.textBaseline = 'alphabetic'; } }
/* ==== Bild ==== */
let vt = 0, hudT = 0, lastF = now(), listT = 0;
function frame() {
  pump(); const t = now(), dt = Math.min(.1, (t - lastF) / 1000); lastF = t; vt += dt * 60; moveFx(dt); A.shake = Math.max(0, A.shake - dt * 40); const r = Math.min(2, devicePixelRatio || 1), L = lay(); if (cv.width !== Math.round(L.W * r) || cv.height !== Math.round(L.Hh * r)) { cv.width = Math.round(L.W * r); cv.height = Math.round(L.Hh * r); }
  g2.setTransform(r, 0, 0, r, 0, 0); const R = A.R, on = R && A.st && A.C && ['play', 'result', 'intro'].includes(R.ph);
  if (on) { const me = slots().filter(i => i >= 0); scene(g2, { st: A.st, C: A.C, t: vt, pos: i => { const p = A.st.p[i], e = A.err[i] || [0, 0]; return [p.x + e[0], p.y + e[1]]; }, chr: i => R.ro[i].c, team: A.C.G.two || R.mode === 'team', me, fx: FX }, L.W, L.Hh, L.x, L.y, L.s, CALM ? 0 : A.shake); pads(g2); if (R.ph !== 'play') { g2.fillStyle = 'rgba(20,14,60,.5)'; g2.fillRect(0, 0, L.W, L.Hh); } }
  else fair(g2, L.W, L.Hh, t / 1000);
  if (t > hudT) { hudT = t + 160; hud(); } if (A.view === 'menu' && t > listT) { listT = t + 600; list(); } requestAnimationFrame(frame);
}
function hud() {
  const R = A.R, on = R && R.ph === 'play' && A.st; $('#hud').hidden = !on; if (!on) return; const st = A.st, C = A.C, me = slots(), s = Math.max(0, Math.ceil((st.end - Math.max(st.t, st.h0)) / 60 / (C.mod === 'fast' ? 2 : 1))); $('#tm').textContent = st.ov ? '' : s;
  const h = C.G.two ? [0, 1].map(g => `<span style="background:${TEAM[g][1]};color:#fff;padding-left:9px">${TEAM[g][0]} ${st.sc[g] | 0}</span>`).join('') : R.ro.map((r, i) => `<span class="${st.p[i].out ? 'o' : ''} ${me.includes(i) ? 'me' : ''}" ${R.mode === 'team' ? `style="border-color:${TEAM[r.g][1]}"` : ''}><img src="${face[r.c]}" alt="${esc(r.n)}">${C.G.show ? esc(C.G.show(st.p[i])) : ''}</span>`).join(''); const c = $('#ch'); if (c.dataset.h !== h) { c.dataset.h = h; c.innerHTML = h; }
}
/* ==== Bildschirme ==== */
const btn = (a, t, c = '', v = '', x = '') => `<button data-a="${a}" data-v="${esc(v)}" class="${c}" ${x}>${t}</button>`, img = (c, x = '') => `<img src="${face[c] || face[0]}" alt="" ${x}>`;
const bar = d => `<div class="bar"><i style="animation-duration:${d}s"></i></div>`, chars = (sel, used = []) => `<div class="fig" role="group" aria-label="Figur wählen">${MON.map((m, c) => `<button data-a="chr" data-v="${c}" class="${c === sel ? 'on' : ''}" aria-label="${m[0]}" ${used.includes(c) ? 'disabled' : ''}>${img(c)}</button>`).join('')}</div>`;
const VIEW = {
  menu: () => `<div class="in menu"><h1>Rambo Zambo</h1>${A.msg ? `<p class="note">${esc(A.msg)}</p>` : ''}<div class="box"><label for="nm">Dein Name</label><input id="nm" maxlength="12" autocomplete="off" placeholder="Spitzname" value="${esc(A.name)}">${chars(A.c)}<div id="ls"></div>${btn('solo', 'Gegen Computer spielen', 'go')}<div class="two">${btn('duo', 'Zu zweit an einem Gerät', 'y')}${btn('make', 'Online-Raum öffnen', 'q', '', 'id="mk"')}</div><p class="sm" id="nt"></p></div></div>`,
  wait: () => `<div class="in"><div class="box"><h2>Verbinde …</h2>${btn('out', 'Abbrechen')}</div></div>`,
  lobby() {
    const R = A.R, h = A.host, me = R.pl.find(p => p.id === A.id) || {};
    return `<div class="in"><div class="box"><h2>${A.off ? A.duo ? 'Zu zweit' : 'Gegen Computer' : 'Raum von ' + esc((R.pl.find(p => p.id === (h ? A.id : A.hostId)) || {}).n || '')}</h2>${A.msg ? `<p class="note">${esc(A.msg)}</p>` : ''}${A.off ? '' : `<p class="sm">Mitspieler öffnen dieselbe Seite und tippen im Menü auf diesen Raum.</p>`}<ul>${[0, 1, 2, 3, 4, 5].map(i => { const p = R.pl[i]; return p ? `<li class="${mine().includes(p.id) ? 'me' : ''}">${img(p.c)}<span>${esc(p.n)}<small>${p.b ? 'Computer' : p.id === (h ? A.id : A.hostId) && !A.off ? 'Gastgeber' : 'spielt mit'}</small></span>${h && p.b ? btn('kick', 'Raus', '', p.id) : ''}</li>` : h ? `<li class="gap">${btn('bot', '+ Computergegner')}</li>` : '<li class="gap">Freier Platz</li>'; }).join('')}</ul>${chars(me.c, R.pl.filter(p => p.id !== A.id && !(h && p.b)).map(p => p.c))}${h ? btn('modes', 'Modus wählen', 'go') : '<p class="note">Gleich geht’s los, der Gastgeber wählt den Modus.</p>'}</div></div>`;
  },
  modes() {
    const s = A.sub, chip = (a, v, t, on, x) => btn(a, t, on ? 'y' : '', v, x);
    if (s === 'free') return `<div class="in"><div class="box wide"><h2>Welches Minispiel?</h2><div class="games">${IDS.map(k => `<button data-a="free" data-v="${k}"><img src="${pic(k)}" alt=""><span>${GAMES[k].name}</span></button>`).join('')}</div>${btn('modes', 'Zurück')}</div></div>`;
    if (s === 'team') return `<div class="in"><div class="box"><h2>Teams</h2><p>Freie Plätze füllen Computergegner. Die Teams werden ausgelost.</p><div class="two">${chip('size', 2, '2 gegen 2', A.size === 2 && A.R.pl.length < 5, A.R.pl.length > 4 ? 'disabled' : '')}${chip('size', 3, '3 gegen 3', A.size === 3 || A.R.pl.length > 4)}</div>${btn('go', 'Los!', 'go', 'team')}${btn('modes', 'Zurück')}</div></div>`;
    if (s === 'cup') return `<div class="in"><div class="box"><h2>Turnier</h2><p>Wie viele Minispiele? Punkte nach Platz: 10, 7, 5, 3, 2, 1.</p><div class="two" style="grid-template-columns:1fr 1fr 1fr">${[4, 6, 9].map(v => chip('rounds', v, v, A.rounds === v)).join('')}</div>${btn('go', 'Los!', 'go', 'cup')}${btn('modes', 'Zurück')}</div></div>`;
    return `<div class="in"><div class="box wide"><h2>Modus wählen</h2><div class="modes">${Object.entries(MODES).map(([k, m]) => `<button data-a="mode" data-v="${k}">${m[0]}<small>${m[1]}</small></button>`).join('')}</div>${btn('back', 'Zurück')}</div></div>`;
  },
  vote() { const R = A.R, me = A.vote && A.vote[0] === R.rd ? A.vote[1] : -1; return `<div class="in"><div class="box wide"><h2>Was spielen wir?</h2><div class="games">${R.vt.map((k, i) => `<button data-a="vote" data-v="${i}" class="${me === i ? 'on' : ''}"><img src="${pic(k)}" alt=""><span>${GAMES[k].name}<br>${R.pl.filter(p => p.v === i).length} Stimmen</span></button>`).join('')}</div>${bar(12)}</div></div>`; },
  intro() {
    const R = A.R, G = GAMES[R.gid], S = slots(), t = G.two || R.mode === 'team', b = R.boss;
    const how = touchy && A.duo ? `Legt das Gerät zwischen euch: ${R.ro[S[0]] ? esc(R.ro[S[0]].n) : 'Spieler 1'} spielt unten, Spieler 2 oben. Stick zum Bewegen, roter Knopf: ${G.act}.` : touchy ? `Links ziehen zum Bewegen, roter Knopf: ${G.act}.` : A.duo ? `Spieler 1: WASD und Leertaste. Spieler 2: Pfeiltasten und Enter. Aktion: ${G.act}.` : `WASD oder Pfeiltasten bewegen, Leertaste: ${G.act}.`;
    return `<div class="in"><div class="box"><p class="sm">${R.ko ? `K. o., noch ${R.ro.length} dabei` : R.rn > 1 ? `Runde ${R.rd} von ${R.rn}` : MODES[R.mode][0]}</p><h2>${G.name}</h2><img class="pic" src="${pic(R.gid)}" alt="">${MODS[R.mod] ? `<p class="note">${MODS[R.mod][0]}: ${MODS[R.mod][1]}</p>` : ''}${b >= 0 ? `<p class="note">${S.includes(b) ? 'Du bist der Boss! Ein Sieg bringt dir 3 Punkte.' : esc(R.ro[b].n) + ' ist der Boss. Besiegt ihn gemeinsam!'}</p>` : ''}<p>${G.goal}</p><p class="sm">${how}</p>${t ? `<div class="two">${[0, 1].map(g => `<div style="background:${TEAM[g][1]};color:#fff;border-radius:12px;padding:8px;text-align:center;font-weight:800">${TEAM[g][0]}<br>${R.ro.filter(r => r.g === g).map(r => esc(r.n)).join(', ')}</div>`).join('')}</div>` : ''}${S.every(i => i < 0) ? '<p class="note">Du schaust diese Runde zu.</p>' : ''}${bar(R.mod || b >= 0 ? 11 : 9)}${A.host ? btn('skip', 'Los!', 'go') : ''}</div></div>`;
  },
  result() {
    const R = A.R, o = R.out || []; return `<div class="in"><div class="box"><h2>${R.ko ? o.length ? R.ro.filter(r => o.includes(r.id)).map(r => esc(r.n)).join(' und ') + (o.length > 1 ? ' fliegen raus!' : ' fliegt raus!') : 'Gleichstand, alle bleiben drin!' : 'Zwischenstand'}</h2><ul>${R.res.map(r => { const q = R.ro[r.i]; return `<li class="${mine().includes(q.id) ? 'me' : ''}"><i>${r.k}.</i>${img(q.c)}<span>${esc(q.n)}<small>${esc(r.s)}</small></span>${R.ko ? '' : `<small>+${r.a | 0}</small><b>${R.pts[q.id] | 0}</b>`}</li>`; }).join('')}</ul>${bar(9)}${A.host ? btn('next', 'Weiter', 'go') : ''}</div></div>`;
  },
  final() {
    const R = A.R, F = R.fin || [], w = F.filter(f => f.k === 1), n = w.map(f => esc(f.n)); const crew = R.mode === 'team' ? R.ro.filter(r => w.some(f => f.t === r.g)).map(r => r.c) : w.map(f => f.c), pt = R.mode !== 'ko' && R.mode !== 'free';
    return `<div class="in"><div class="box"><div class="crew">${crew.map(c => img(c)).join('')}</div><h2>${n.length > 1 ? n.join(' und ') + ' teilen sich den Sieg!' : (n[0] || '') + ' gewinnt!'}</h2><ul>${F.map(f => `<li class="${mine().includes(f.id) ? 'me' : ''}"><i>${f.k}.</i>${f.t === undefined ? img(f.c) : `<small style="width:26px;height:26px;border-radius:50%;background:${TEAM[f.t][1]}"></small>`}<span>${esc(f.n)}${f.s ? `<small>${esc(f.s)}</small>` : ''}</span>${pt ? `<b>${f.p}</b>` : ''}</li>`).join('')}</ul>${A.host ? `<div class="two">${btn('again', 'Nochmal', 'go')}${btn('lobby', 'Anderer Modus', 'y')}</div>` : '<p class="note">Der Gastgeber startet die nächste Partie.</p>'}</div></div>`;
  },
  ask: () => `<div class="in"><div class="box"><h2>Wirklich aufhören?</h2><div class="two">${btn('out', 'Aufhören', 'go')}${btn('stay', 'Weiterspielen', 'y')}</div></div></div>`
};
let shown = '';
function ui() {
  const v = A.ask ? 'ask' : A.view === 'room' ? (A.R.ph === 'lobby' && A.sub ? 'modes' : A.R.ph) : A.view, h = VIEW[v] ? VIEW[v]() : ''; $('#bye').hidden = A.view === 'menu' || A.view === 'wait'; if (h === shown) return; const s = $('#scr'), same = s.dataset.v === v, y = s.scrollTop; shown = h; s.innerHTML = h; s.dataset.v = v; s.scrollTop = same ? y : 0; if (v === 'menu') list();
}
function list() { const l = $('#ls'); if (!l) return; const r = rooms(), h = r.length ? '<ul>' + r.map(o => `<li><span>Raum von ${esc(clean(o.n) || '?')}<small>${o.k | 0} von 6 dabei${o.p ? ', spielen gerade' : ''}</small></span>${btn('join', 'Mitspielen', 'y', o.c)}</li>`).join('') + '</ul>' : ''; if (l.dataset.h !== h) { l.dataset.h = h; l.innerHTML = h; } $('#mk').disabled = !LOB; $('#nt').textContent = LOB ? 'Offene Räume deiner Freunde erscheinen hier von selbst.' : NONET; }
let NONET = 'Online-Räume werden verbunden …';
const named = () => { const i = $('#nm'); if (i) A.name = clean(i.value); mem.set('name', A.name); if (A.name) return true; A.msg = 'Gib zuerst deinen Namen ein.'; ui(); const j = $('#nm'); if (j) j.focus(); return false; };
const soft = () => { const i = $('#nm'); if (i) { A.name = clean(i.value); mem.set('name', A.name); } A.msg = ''; };
const host = f => v => { if (A.host) f(v); };
const DO = {
  solo() { soft(); local(false); }, duo() { soft(); local(true); }, make() { if (LOB && named()) online(); }, join(v) { if (LOB && named()) online(v); },
  chr(v) { soft(); v = +v; if (A.view === 'menu') { A.c = v; mem.set('c', v); ui(); return; } A.c = v; mem.set('c', v); if (A.host) { const me = A.R.pl.find(p => p.id === A.id), o = A.R.pl.find(p => p.c === v && p !== me); if (o && !o.b) return; if (o) o.c = me.c; me.c = v; share(); ui(); } else sendMe(); },
  bot: host(() => { addBot(); share(); ui(); }), kick: host(v => { A.R.pl = A.R.pl.filter(p => p.id !== v); share(); ui(); }), modes: host(() => { A.msg = ''; A.sub = 'all'; ui(); }), back() { A.sub = ''; ui(); },
  mode: host(v => { if (['team', 'cup', 'free'].includes(v)) { A.sub = v; ui(); } else { A.sub = ''; start(v); } }), free: host(v => { A.sub = ''; A.last = v; start('free', v); }), go: host(v => { A.sub = ''; start(v); }), size(v) { A.size = +v; ui(); }, rounds(v) { A.rounds = +v; ui(); },
  skip: host(() => { if (A.R.ph === 'intro') setPh('play'); }), next: host(() => { if (A.R.ph === 'result') after(); }), again: host(() => start(A.R.mode, A.R.mode === 'free' ? A.R.gid : undefined)), lobby: host(() => { A.R.ro = null; A.st = null; setPh('lobby'); A.sub = 'all'; ui(); }),
  vote(v) { A.vote = [A.R.rd, +v]; if (A.host) { A.R.pl.find(p => p.id === A.id).v = +v; if (A.duo) A.R.pl.find(p => p.id === 'b').v = +v; share(); } else sendMe(); ui(); },
  out() { leave(); }, stay() { A.ask = 0; A.stop = 0; ui(); }
};
$('#scr').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; SND.wake(); SND.play('click'); b.blur(); DO[b.dataset.a](b.dataset.v); });
$('#scr').addEventListener('input', e => { if (e.target.id === 'nm') { A.name = clean(e.target.value); mem.set('name', A.name); } });
$('#bye').onclick = () => { A.ask = A.ask ? 0 : 1; A.stop = A.ask && A.off; for (const k in KEY) KEY[k] = 0; $('#bye').blur(); ui(); };
const sndIcon = () => { $('#snd').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/>${SND.on ? '<path d="M17 8q4 4 0 8"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>'}</svg>`; $('#snd').setAttribute('aria-pressed', SND.on); };
SND.on = mem.get('mute') !== '1'; sndIcon(); $('#snd').onclick = () => { SND.on = !SND.on; mem.set('mute', SND.on ? '0' : '1'); SND.wake(); sndIcon(); $('#snd').blur(); };
addEventListener('pagehide', () => { if (A.room) A.room.leave().catch(() => { }); });
/* Hintergrund-Tab: ein Worker hält den Takt des Gastgebers am Laufen */
try { new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),30)'], { type: 'text/javascript' }))).onmessage = () => { if (document.hidden && !A.off) pump(); }; } catch (e) { }
(async () => { try { LOB = window.claude && claude.use ? await claude.use('room') : null; } catch (e) { } if (!LOB) NONET = 'Online-Räume gibt es nur, wenn die Seite in Claude geöffnet und man angemeldet ist.'; list(); })();
ui(); requestAnimationFrame(frame);
