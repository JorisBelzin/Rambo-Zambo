'use strict';
/* Online-Räume ohne Konto. Liefert dieselbe Schnittstelle wie die Räume in Claude
   (peers, presence, leave), damit app.js nur eine Art Raum kennen muss.

   1. Alle Geräte verbinden sich über WebSocket mit öffentlichen MQTT-Vermittlern.
      Es laufen mehrere gleichzeitig, damit ein Ausfall nicht stört.
   2. Darüber verabreden sie eine direkte Verbindung (WebRTC) zum Gastgeber.
      Klappt die nicht, läuft das Spiel weiter über den Vermittler.
   Raumname und Schlüssel werden aus dem Raumcode berechnet, Nachrichten sind verschlüsselt. */
const BROKERS = window.RZ_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
const ICE_SERVERS = window.RZ_ICE || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE_RE = /^[A-HJ-NP-Z]{5}$/;
const randId = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
const newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map(b => CODE_ABC[b % 24]).join('');

/* Kleiner MQTT-3.1.1-Klient: verbinden, abonnieren, senden, empfangen */
class Mqtt {
  constructor(url, onMsg, onUp) { Object.assign(this, { url, onMsg, onUp, subs: new Set(), up: false, dead: false, wait: 700, buf: new Uint8Array(0) }); this.open(); }
  open() {
    if (this.dead) return; let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return; } this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0);
    const slow = setTimeout(() => { if (!this.up) ws.close(); }, 9000);
    ws.onopen = () => this.pkt(0x10, [...Mqtt.str('MQTT'), 4, 2, 0, 30, ...Mqtt.str('rz' + randId(16))]);
    ws.onmessage = e => { const a = new Uint8Array(e.data), b = new Uint8Array(this.buf.length + a.length); b.set(this.buf); b.set(a, this.buf.length); this.buf = b; this.read(); };
    ws.onclose = () => { clearTimeout(slow); clearInterval(this.ping); const was = this.up; this.up = false; if (was) this.wait = 700; if (!this.dead) setTimeout(() => this.open(), this.wait = Math.min(15000, this.wait * 1.8)); };
    ws.onerror = () => { };
  }
  static str(s) { const b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  pkt(type, head, body) {
    if (!this.ws || this.ws.readyState !== 1) return; let n = head.length + (body ? body.length : 0); const l = []; do { let d = n % 128; n = n / 128 | 0; l.push(n ? d | 128 : d); } while (n);
    const o = new Uint8Array(1 + l.length + head.length + (body ? body.length : 0)); o[0] = type; o.set(l, 1); o.set(head, 1 + l.length); if (body) o.set(body, 1 + l.length + head.length); this.ws.send(o);
  }
  read() {
    for (; ;) {
      const b = this.buf; let n = 0, k = 1, m = 1; for (; ;) { if (k >= b.length) return; n += (b[k] & 127) * m; m *= 128; if (!(b[k++] & 128)) break; if (k > 5) return this.ws.close(); } if (n > 65536) return this.ws.close(); if (b.length < k + n) return;
      const p = b.slice(k, k + n), t = b[0] >> 4; this.buf = b.slice(k + n);
      if (t === 2) { if (p[1]) { this.ws.close(); return; } for (const s of this.subs) this.pkt(0x82, [0, 1, ...Mqtt.str(s), 0]); this.ping = setInterval(() => this.pkt(0xC0, []), 20000); }
      else if (t === 9) { this.up = true; this.onUp(); } else if (t === 3) { const L = p[0] << 8 | p[1]; this.onMsg(p.slice(2 + L + (b[0] & 6 ? 2 : 0))); }
    }
  }
  sub(t) { if (this.subs.has(t)) return; this.subs.add(t); if (this.up) this.pkt(0x82, [0, 1, ...Mqtt.str(t), 0]); }
  pub(t, body) { if (this.up && this.ws.bufferedAmount < 60000) this.pkt(0x30, Mqtt.str(t), body); }
  close() { this.dead = true; clearInterval(this.ping); try { this.pkt(0xE0, []); this.ws.close(); } catch (e) { } }
}

const WEB = {
  ok: () => !!(window.WebSocket && window.crypto && crypto.subtle),
  async join(code) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('rambo-zambo-1'), iterations: 150000 }, base, 512));
    const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), topic = 'rz1/' + [...bits.slice(32, 48)].map(b => b.toString(16).padStart(2, '0')).join('');
    return new Promise((ok, no) => { const r = new WebRoom(key, topic, () => { clearTimeout(t); ok(r); }), t = setTimeout(() => { r.leave(); no(new Error('kein Vermittler')); }, 12000); });
  }
};
class WebRoom {
  constructor(key, topic, ready) {
    Object.assign(this, { key, topic, id: randId(10), P: new Map(), meta: {}, own: {}, seq: Date.now() * 100, list: null, rtc: new Map(), lastMeta: 0, lastFast: 0, gone: false, fb: -1, byes: new Map() });
    this.B = BROKERS.map((u, i) => { const b = new Mqtt(u, d => this.recv(d, i), () => { ready(); this.flush(); }); b.sub(topic + '/a'); return b; }); this.timer = setInterval(() => this.beat(), 500);
  }
  /* ---- Schnittstelle wie in Claude ---- */
  peers() { if (!this.list) this.list = [{ peer: this.id, sameTab: true, isMe: true, kind: 'viewer', presence: this.own }, ...[...this.P].map(([peer, p]) => ({ peer, sameTab: false, isMe: false, kind: 'viewer', presence: p.pr }))]; return this.list; }
  async presence(o) {
    let m = 0; for (const k in o) { if (o[k] === null) { delete this.own[k]; if (k in this.meta) { delete this.meta[k]; m = 1; } } else { this.own[k] = o[k]; if (k === 'me' || k === 'h') { this.meta[k] = o[k]; m = 1; } } }
    this.list = null; if (o.h) this.B.forEach(b => b.sub(this.topic + '/h')); if (m) this.flush(); if (o.s) this.fast({ s: o.s }); if (o.i) this.fast({ i: o.i });
  }
  async leave() { if (this.gone) return; this.gone = true; clearInterval(this.timer); for (const r of this.rtc.values()) r.pc.close(); try { const d = await this.seal({ f: this.id, q: ++this.seq, b: 1 }); this.B.forEach(b => b.pub(this.topic + '/a', d)); } catch (e) { } setTimeout(() => this.B.forEach(b => b.close()), 150); }
  how() { const h = this.host(), r = [...this.rtc.values()].filter(r => r.dc && r.dc.readyState === 'open').length; return this.meta.h ? r + '/' + this.P.size : h && r ? 'direkt' : 'vermittelt'; }
  /* ---- Senden ---- */
  host() { let h = null; for (const [id, p] of this.P) { const x = p.pr.h; if (x && x.R && (!h || x.R.ep > h[1] || x.R.ep === h[1] && id < h[0])) h = [id, x.R.ep]; } return h && h[0]; }
  async seal(m) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, new TextEncoder().encode(JSON.stringify(m)))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
  direct(m, id) { const r = this.rtc.get(id); if (!r || !r.dc || r.dc.readyState !== 'open') return false; if (r.dc.bufferedAmount < 30000) try { r.dc.send(JSON.stringify(m)); } catch (e) { return false; } return true; }
  async flush() { // seltene, wichtige Daten: über alle Wege
    if (this.gone) return; this.lastMeta = performance.now(); const m = { f: this.id, q: ++this.seq, m: this.meta, fb: this.fb }; for (const id of this.rtc.keys()) this.direct(m, id); const d = await this.seal(m); this.B.forEach(b => b.pub(this.topic + '/a', d));
  }
  async fast(x) { // Spielstand und Eingaben: direkt, sonst über einen gemeinsamen Vermittler
    if (this.gone) return; const m = { f: this.id, q: ++this.seq, x }, h = x.i && this.host(); if (x.i) { if (!h || this.direct(m, h)) return; } else { let all = true; for (const id of this.P.keys()) if (!this.direct(m, id)) all = false; if (all) return; }
    const t = performance.now(); if (t - this.lastFast < 75) return; this.lastFast = t; const n = x.i ? (this.P.get(h) || {}).fb : this.fb, d = await this.seal(m), to = this.topic + (x.i ? '/h' : '/a'); if (this.B[n] && this.B[n].up) this.B[n].pub(to, d); else this.B.forEach(b => b.pub(to, d));
  }
  async signal(id, w) { const d = await this.seal({ f: this.id, q: ++this.seq, t: id, w }); this.B.forEach(b => b.pub(this.topic + '/a', d)); }
  beat() {
    const t = performance.now(); if (this.gone) return; if (t - this.lastMeta > 1000) this.flush();
    for (const [id, p] of this.P) if (t - p.at > 6500) { this.P.delete(id); this.drop(id); this.list = null; }
    if (this.meta.h) { const f = this.B.findIndex((b, i) => b.up && [...this.P.values()].every(p => t - (p.via[i] || -1e9) < 5000)); if (f !== this.fb) { this.fb = f; this.flush(); } }
    else { const h = this.host(); for (const id of this.rtc.keys()) if (id !== h) this.drop(id); if (h) { const r = this.rtc.get(h); if (!r) this.call(h, 1); else if (!(r.dc && r.dc.readyState === 'open') && t - r.t > 12000 && r.n < 4) { this.drop(h); this.call(h, r.n + 1); } } }
  }
  /* ---- Empfangen ---- */
  async recv(d, via) { let m; try { m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, this.key, d.slice(12)))); } catch (e) { return; } this.take(m, via); }
  take(m, via) {
    if (this.gone || !m || typeof m.f !== 'string' || m.f === this.id || m.f.length !== 10 || !(m.q > 0)) return; if (m.q <= (this.byes.get(m.f) || 0)) return; let p = this.P.get(m.f);
    if (m.b) { if (p) { this.P.delete(m.f); this.drop(m.f); this.list = null; } this.byes.set(m.f, m.q); return; }
    if (!p) { if (!m.m || this.P.size > 11) return; this.P.set(m.f, p = { pr: {}, q: {}, js: {}, via: [], at: 0, fb: -1 }); } p.at = performance.now(); if (via >= 0) p.via[via] = p.at;
    if (m.t) { if (m.t === this.id && m.w && m.q > (p.q.w || 0)) { p.q.w = m.q; this.hear(m.f, m.w).catch(() => this.drop(m.f)); } return; }
    let ch = 0; const n = { ...p.pr };
    if (m.m && m.q > (p.q.m || 0)) { p.q.m = m.q; p.fb = m.fb; for (const k of ['me', 'h']) { const j = m.m[k] ? JSON.stringify(m.m[k]) : ''; if (j !== (p.js[k] || '')) { p.js[k] = j; if (j) n[k] = m.m[k]; else delete n[k]; ch = 1; } } if (!this.meta.me && this.own.me) this.flush(); }
    if (m.x) for (const k of ['s', 'i']) if (m.x[k] && m.q > (p.q[k] || 0)) { p.q[k] = m.q; n[k] = m.x[k]; ch = 1; }
    if (ch) { p.pr = n; this.list = null; }
  }
  /* ---- Direkte Verbindung: Mitspieler ruft an, Gastgeber nimmt ab ---- */
  drop(id) { const r = this.rtc.get(id); if (r) { this.rtc.delete(id); try { r.pc.close(); } catch (e) { } } }
  peer(id, n) { const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS }), r = { pc, n, t: performance.now(), dc: null }; this.rtc.set(id, r); return r; }
  wire(r, dc) { r.dc = dc; dc.onopen = () => this.flush(); dc.onmessage = e => { try { if (e.data.length < 40000) this.take(JSON.parse(e.data), -1); } catch (x) { } }; }
  gather(pc) { return new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); }); }
  async call(id, n) { if (!window.RTCPeerConnection) return; try { const r = this.peer(id, n); this.wire(r, r.pc.createDataChannel('rz', { ordered: false, maxRetransmits: 0 })); await r.pc.setLocalDescription(await r.pc.createOffer()); await this.gather(r.pc); if (this.rtc.get(id) === r) this.signal(id, { o: r.pc.localDescription.sdp }); } catch (e) { } }
  async hear(id, w) {
    if (w.o && this.meta.h && window.RTCPeerConnection) { this.drop(id); const r = this.peer(id, 1); r.pc.ondatachannel = e => this.wire(r, e.channel); await r.pc.setRemoteDescription({ type: 'offer', sdp: w.o }); await r.pc.setLocalDescription(await r.pc.createAnswer()); await this.gather(r.pc); if (this.rtc.get(id) === r) this.signal(id, { a: r.pc.localDescription.sdp }); }
    else if (w.a) { const r = this.rtc.get(id); if (r && r.pc.signalingState === 'have-local-offer') await r.pc.setRemoteDescription({ type: 'answer', sdp: w.a }); }
  }
}

/* QR-Code (Version 4, Stufe L, Maske 0): reicht für Adressen bis 78 Zeichen. Liefert 33x33 Felder oder null. */
function qr(text) {
  const by = new TextEncoder().encode(text), N = 33; if (by.length > 78) return null; const bits = []; const put = (v, n) => { for (let k = n - 1; k >= 0; k--) bits.push(v >> k & 1); };
  put(4, 4); put(by.length, 8); by.forEach(b => put(b, 8)); put(0, Math.min(4, 640 - bits.length)); while (bits.length % 8) bits.push(0); const D = []; for (let k = 0; k < bits.length; k += 8) D.push(parseInt(bits.slice(k, k + 8).join(''), 2)); for (let k = 0; D.length < 80; k++) D.push(k % 2 ? 17 : 236);
  const E = [], L = []; let x = 1; for (let k = 0; k < 255; k++) { E[k] = x; L[x] = k; x <<= 1; if (x > 255) x ^= 285; } const mul = (a, b) => a && b ? E[(L[a] + L[b]) % 255] : 0; let g = [1]; for (let k = 0; k < 20; k++) { const n = [...g, 0]; g.forEach((c, i) => n[i + 1] ^= mul(c, E[k])); g = n; } const r = [...D, ...Array(20).fill(0)]; for (let k = 0; k < 80; k++) { const c = r[k]; if (c) g.forEach((v, i) => r[k + i] ^= mul(v, c)); }
  const all = [...D, ...r.slice(80)], M = [...Array(N)].map(() => Array(N).fill(null)), set = (y, x, v) => { if (y >= 0 && x >= 0 && y < N && x < N) M[y][x] = v ? 1 : 0; };
  for (const [a, b] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const q = Math.max(Math.abs(y - 3), Math.abs(x - 3)); set(a + y, b + x, q !== 2 && q < 4); } for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) set(26 + y, 26 + x, Math.max(Math.abs(y), Math.abs(x)) !== 1); for (let k = 8; k < N - 8; k++) { set(6, k, k % 2 === 0); set(k, 6, k % 2 === 0); }
  const F = 0b111011111000100, f = k => F >> k & 1; for (let k = 0; k < 15; k++) { const v = f(k); if (k < 6) set(k, 8, v); else if (k < 8) set(k + 1, 8, v); else set(N - 15 + k, 8, v); if (k < 8) set(8, N - 1 - k, v); else if (k === 8) set(8, 7, v); else set(8, 14 - k, v); } set(N - 8, 8, 1);
  let i = 0, up = true; for (let c = N - 1; c > 0; c -= 2) { if (c === 6) c--; for (let k = 0; k < N; k++) { const y = up ? N - 1 - k : k; for (const x of [c, c - 1]) if (M[y][x] === null) { const b = i < 800 ? all[i >> 3] >> (7 - i % 8) & 1 : 0; i++; M[y][x] = b ^ ((x + y) % 2 === 0 ? 1 : 0); } } up = !up; } return M;
}
