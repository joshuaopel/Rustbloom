// Player 1 hosts. Friends join with a short code. Two ways to connect, one interface:
//   on the web (GitHub Pages and so on): WebRTC, browser to browser, introduced by PeerJS's public broker
//   inside a Claude artifact, where WebRTC is blocked: the page's own live room
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), v => ABC[v % ABC.length]).join('');
export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export class Net {
  constructor(on) { this.on = on; this.role = 'solo'; this.ids = new Set(); this.parts = new Map(); this.seq = 1; }
  async open(role, code) { this.close(); this.role = role; this.code = code; try { const room = window.claude?.use ? await Promise.race([window.claude.use('room'), new Promise(r => setTimeout(() => r(null), 9000))]) : null; if (window.claude?.use && !room) throw Error('This view cannot connect players. Sign in to Claude, or play the GitHub version'); await (room ? this.viaRoom(room, role, code) : this.viaPeer(role, code)); } catch (e) { const r = this.role; this.close(); throw e instanceof Error ? e : Error('Could not connect'); } }
  // ---- message framing: long messages are split and put back together
  cut(s, max) { if (s.length <= max) return [s]; const id = (this.seq++).toString(36), n = Math.ceil(s.length / max); return Array.from({ length: n }, (_, i) => `~${id}|${i}|${n}|` + s.slice(i * max, (i + 1) * max)); }
  take(from, s) { if (typeof s !== 'string' || s.length > 400000) return; if (s[0] === '~') { const a = s.indexOf('|'), b = s.indexOf('|', a + 1), c = s.indexOf('|', b + 1), k = from + s.slice(0, a), n = +s.slice(b + 1, c), i = +s.slice(a + 1, b); if (!(n > 0 && n < 400 && i < n)) return; let p = this.parts.get(k); if (!p) this.parts.set(k, p = { n, got: 0, l: [] }); if (p.l[i] === undefined) { p.l[i] = s.slice(c + 1); p.got++; } if (p.got < n) return; this.parts.delete(k); s = p.l.join(''); } let m; try { m = JSON.parse(s); } catch { return; } if (m && typeof m === 'object') this.on.msg(from, m); }
  send(m, to) { if (this.role === 'solo' || !this.out) return; this.out(JSON.stringify(m), to, m.k); }
  // ---- WebRTC
  async viaPeer(role, code) {
    if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('./lib/peerjs.min.js', import.meta.url); s.onload = ok; s.onerror = () => no(Error('Could not load the connection library')); document.head.append(s); });
    const q = new URLSearchParams(location.search).get('broker'), o = { debug: 0 }; if (q && local) { const [h, p] = q.split(':'); Object.assign(o, { host: h, port: +p, path: '/', secure: false, config: { iceServers: [] } }); }
    const id = 'rustbloom-' + code.toLowerCase(), peer = this.peer = role === 'host' ? new window.Peer(id, o) : new window.Peer(o), conns = this.conns = new Map();
    const wire = c => { c.on('data', d => this.take(c.peer, d)); const end = () => { if (!conns.delete(c.peer)) return; this.ids.delete(c.peer); this.role === 'guest' ? this.on.down() : this.on.leave(c.peer); }; c.on('close', end); c.on('error', end); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') end(); }); };
    this.out = (s, to) => { const f = this.cut(s, 7000); for (const [k, c] of conns) if (!to || k === to) for (const x of f) if (c.open) c.send(x); };
    await new Promise((ok, no) => {
      const T = setTimeout(() => no(Error(role === 'host' ? 'The connection service did not answer. Try again' : 'No game answered that code')), 15000), fin = f => v => { clearTimeout(T); f(v); };
      peer.on('error', e => { const m = { 'peer-unavailable': 'No game is open with that code', 'unavailable-id': 'taken', network: 'Could not reach the connection service', 'browser-incompatible': 'This browser cannot connect players' }[e.type] || 'Could not connect'; fin(no)(Error(m)); });
      peer.on('disconnected', () => { if (this.peer === peer && !peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { } }, 1500); });
      peer.on('open', () => { if (role === 'host') return fin(ok)(); const c = peer.connect(id, { reliable: true, serialization: 'json' }); c.on('open', () => { conns.set(c.peer, c); this.ids.add(c.peer); wire(c); fin(ok)(); }); });
      if (role === 'host') peer.on('connection', c => c.on('open', () => { conns.set(c.peer, c); this.ids.add(c.peer); wire(c); this.on.join(c.peer); }));
    });
  }
  // ---- Claude room: everyone hears everything, so each message says who it is for. Paced to the room's limits.
  async viaRoom(room, role, code) {
    const r = this.room = await room.join('rb-' + code.toLowerCase()).catch(e => { throw Error(e?.code === 'not_permitted' ? 'Your access to this page does not allow playing together' : 'Could not open the room. Try again'); }), Q = [], me = () => r.peers().find(p => p.sameTab)?.peer; let bad = 0;
    this.offs = [r.on('g', m => { if (m.sameTab || (m.data?.t && m.data.t !== me())) return; if (this.role === 'guest') { if (!this.boss) { if (!m.data.h) return; this.boss = m.peer; } if (m.peer !== this.boss) return; } else if (!this.ids.has(m.peer)) { this.ids.add(m.peer); this.on.join(m.peer); } this.take(m.peer, m.data?.d); }), r.onPeers(c => { for (const p of c.left) { if (this.role === 'guest' ? p.peer === this.boss : this.ids.delete(p.peer)) this.role === 'guest' ? this.on.down() : this.on.leave(p.peer); } })];
    this.out = (s, to, k) => { if (k === 's' || k === 'p') { const i = Q.findIndex(q => q.k === k && q.t === to); if (i >= 0) Q.splice(i, 1); } for (const d of this.cut(s, 2400)) Q.push({ k, t: to, d }); };
    this.pump = setInterval(() => { for (let n = 0; n < 2 && Q.length; n++) { const q = Q.shift(); r.emit('g', { t: q.t, d: q.d, h: role === 'host' ? 1 : undefined }).catch(e => { if (e?.code === 'not_permitted' && !bad++) this.on.toast('Viewers can watch but not play. Ask the owner for edit access'); }); } }, 70); this.slow = true;
  }
  drop(id) { const c = this.conns?.get(id); if (c) c.close(); this.ids.delete(id); }
  close() { clearInterval(this.pump); this.offs?.forEach(f => f()); this.offs = null; this.room?.leave?.().catch?.(() => { }); this.room = null; const p = this.peer; this.peer = null; p?.destroy(); this.conns = null; this.out = null; this.boss = null; this.ids.clear(); this.parts.clear(); this.role = 'solo'; this.slow = false; }
}
