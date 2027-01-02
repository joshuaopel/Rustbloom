// The host's side of the world: physics for bodies, creatures, growth, turrets and the Wurm.
import { W, H, SEA, A, B, TILES, WALLS, OBJ, FOLK, thin, flat, upright } from './data.js';
export const KIND = {
  gloop: { hp: 22, dmg: 9, w: .8, h: .68, loot: [['cog', 1, 3, .9], ['gel', 1, 2, 1], ['seed', 1, 1, .15]] }, mite: { hp: 30, dmg: 12, w: .8, h: .5, loot: [['cog', 2, 4, .9], ['copper', 1, 3, .6], ['scrap', 1, 3, .5], ['iron', 1, 2, .3], ['gel', 1, 1, .3]] },
  flit: { hp: 18, dmg: 10, w: .5, h: .5, fly: 1, loot: [['cog', 2, 4, .9], ['cap', 1, 1, .5], ['seed', 1, 1, .3], ['gel', 1, 1, .3]] }, pip: { hp: 1e9, dmg: 0, w: .4, h: .5, pal: 1, loot: [] }, wurm: { hp: 560, dmg: 20, w: 1.4, h: 1.4, boss: 1, loot: [] },
};
for (const k in FOLK) KIND[k] = { hp: 1e9, dmg: 0, w: .6, h: .92, pal: 1, folk: 1, loot: [] };
export const overlap = (w, x, y, hw, h, robot) => { for (let j = Math.floor(y + .001); j <= Math.floor(y + h - .001); j++) for (let i = Math.floor(x - hw + .001); i <= Math.floor(x + hw - .001); i++) { const t = w.t(i, j); if (t) { if (!thin(t)) return true; const mid = x + hw > i + .351 && x - hw < i + .649; if (flat(t) ? y + h > j + .721 || (mid && w.stub(i, j)) : mid) return true; } else { const o = w.objAt(i, j); if (o && o.k === 'door' && !(robot && o.open) && x + hw > i + .38 && x - hw < i + .62) return true; } } return false; };
const slab = (w, x, y, hw, h) => { for (let j = Math.floor(y + .001); j <= Math.floor(y + h - .001); j++) for (let i = Math.floor(x - hw + .001); i <= Math.floor(x + hw - .001); i++) if (upright(w.t(i, j)) && x + hw > i + .351 && x - hw < i + .649) return true; return false; };
// moves a body through the tiles. b: {x, y (feet), vx, vy}. Returns what it touched.
export function move(w, b, dt, hw, h, o = {}) {
  const r = { ground: false, wall: 0, roof: false }, n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * dt / .3)), q = dt / n;
  for (let k = 0; k < n; k++) {
    let nx = b.x + b.vx * q; if (!overlap(w, nx, b.y, hw, h, o.robot)) b.x = nx; else { const up = o.step && (b.vy <= .5) && !slab(w, nx, b.y, hw, h) && !overlap(w, nx, b.y + 1.02, hw, h, o.robot) && !overlap(w, b.x, b.y + 1.02, hw, h, o.robot) && (b.on || overlap(w, b.x, b.y - .12, hw, .1, o.robot)); if (up) { const y0 = b.y; b.y = Math.floor(b.y + .05) + 1.001; b.x = nx; b.stepped = (b.stepped || 0) + b.y - y0; if (b.vy < 0) b.vy = 0; r.ground = true; } else { r.wall = Math.sign(b.vx); b.x = b.vx > 0 ? Math.floor(b.x + hw + .0005) + 1 - hw - .0005 : Math.floor(b.x - hw - .0005) + hw + .0005; if (overlap(w, b.x, b.y, hw, h, o.robot)) b.x = nx - b.vx * q; b.vx = 0; } }
    const ny = b.y + b.vy * q; let hit = overlap(w, b.x, ny, hw, h, o.robot), pf = false;
    if (!hit && b.vy <= 0 && !o.drop) { const c = Math.floor(ny - .005); if (b.y >= c + .999) for (let i = Math.floor(b.x - hw); i <= Math.floor(b.x + hw); i++) { const p = w.objAt(i, c); if (p && p.k === 'platform' && ny <= c + 1) { pf = true; hit = true; b.y = c + 1; } } }
    if (!hit) b.y = ny; else { if (b.vy < 0) { r.ground = true; if (!pf) { const top = Math.floor(ny + .001) + 1; b.y = top < b.y + .02 ? top : Math.floor(b.y + .0005); } if (overlap(w, b.x, b.y, hw, h, o.robot)) b.y += .001; r.hit = -b.vy; } else { r.roof = true; } b.vy = 0; }
  }
  // On very short frames a body can sink by less than the collision margin. Rest it on the surface instead of letting it slip in.
  if (!r.ground && b.vy <= 0 && b.vy > -2) { const top = Math.round(b.y); if (Math.abs(b.y - top) < .004 && !overlap(w, b.x, top, hw, h, o.robot) && overlap(w, b.x, top - .01, hw, h, o.robot)) { r.ground = true; r.hit = -b.vy; b.y = top; b.vy = 0; } }
  return r;
}
const R = Math.random, pick = a => a[Math.floor(R() * a.length)];
export class Sim {
  constructor(w, ev) { this.w = w; this.ev = ev; this.cr = new Map(); this.id = 1; this.t = 0; this.sp = 0; this.players = new Map(); this.wt = 0; this.gt = 0; w.log = { ed: new Map(), wa: new Map(), ob: [] }; w.lostFloor = o => o.k !== 'lander'; this.dmg = new Map(); this.ft = 5; w.folk ||= []; w.day ||= 1; for (const f of w.folk) this.settle(f); }
  spawn(k, x, y, v = 0) { const K = KIND[k], c = { id: this.id++, k, x, y, vx: 0, vy: 0, dir: R() < .5 ? -1 : 1, hp: K.hp, max: K.hp, v, t: R() * 3, by: new Set() }; this.cr.set(c.id, c); return c; }
  nearest(x, y, far = 99) { let b = null, d = far; for (const p of this.players.values()) { if (p.dead) continue; const q = Math.hypot(p.x - x, p.y + .5 - y); if (q < d) { d = q; b = p; } } return b && [b, d]; }
  hit(id, dmg, kx, ky, by) { const c = this.cr.get(id); if (!c || KIND[c.k].pal || !(dmg > 0)) return; dmg = Math.min(dmg, 60); c.hp -= dmg; c.by.add(by); c.hurt = .2; if (!KIND[c.k].boss) { c.vx += kx * 5; c.vy = Math.max(c.vy, 3.5) * (ky >= 0 ? 1 : .4); c.stun = .25; } if (c.hp <= 0) this.die(c); }
  die(c) { this.cr.delete(c.id); const items = []; if (c.k === 'wurm') { for (const p of this.players.values()) this.ev.loot(p.id, [['heart', 1], ['prism', 6], ['cobalt', 8], ['gold', 8]], c.x, c.y, 'wurm'); this.ev.toast('The Wurm is beaten. It left a heart behind'); return; } for (const [k, a, b, p] of KIND[c.k].loot) if (R() < p) items.push([k, a + Math.floor(R() * (b - a + 1))]); for (const id of c.by) this.ev.loot(id, items, c.x, c.y + .3, c.k); if (!c.by.size) this.ev.loot(0, [], c.x, c.y, c.k); }
  lure(p) { for (const c of this.cr.values()) if (c.k === 'wurm') return false; const c = this.spawn('wurm', p.x + (R() < .5 ? -1 : 1) * 14, Math.max(6, p.y - 20)); c.hp = c.max = KIND.wurm.hp + 320 * (this.players.size - 1); c.seg = Array.from({ length: 14 }, (_, i) => [c.x, c.y - i * .9]); c.a = 1.5; this.ev.toast('The ground is shaking. The Wurm is coming'); return true; }
  night() { return Math.sin(this.w.time * Math.PI * 2) < -.05; }
  tick(dt) {
    const w = this.w; this.t += dt; const was = w.time; w.time = (w.time + dt / (Math.sin(w.time * Math.PI * 2) > 0 ? 620 : 380)) % 1; if (w.time < was) w.day++; this.town(dt); this.mend(dt);
    this.wt += dt; if (this.wt > .1) { this.wt = 0; w.flow(); } this.gt += dt; if (this.gt > .25) { this.grow(this.gt); this.gt = 0; } this.sp += dt; if (this.sp > .8) { this.sp = 0; this.populate(); }
    for (const c of this.cr.values()) this.think(c, dt); this.turrets(dt);
  }
  populate() {
    const w = this.w, n = this.night(); for (const p of this.players.values()) {
      if (p.dead) continue; let near = 0, pals = 0; for (const c of this.cr.values()) if (!KIND[c.k].folk && Math.hypot(c.x - p.x, c.y - p.y) < 34) KIND[c.k].pal ? pals++ : near++;
      const X = Math.floor(p.x), deep = p.y < w.top[Math.min(W - 1, Math.max(0, X))] - 7, cap = deep ? 4 : n ? 5 + Math.min(3, w.folk.length) : 2; const green = w.lifeNear(p.x);
      if (near < cap && R() < (deep ? .38 : n ? .5 : .24) && this.t > 12) for (let k = 0; k < 14; k++) { const s = R() < .5 ? -1 : 1, x = Math.floor(p.x + s * (deep ? 11 + R() * 11 : 15 + R() * 9)); let y = deep ? Math.floor(p.y + (R() - .5) * 22) : w.top[Math.min(W - 1, Math.max(0, x))] + 5; if (x < 4 || x > W - 5 || y < 4) continue; while (y > 4 && !w.t(x, y - 1)) y--; if (w.t(x, y) || w.t(x, y + 1) || WALLS[w.wl(x, y)]?.built || w.wat(x, y)) continue; if (this.nearest(x, y, 10)) continue; if (this.lit(x, y)) break; if (!deep && !n && green > .55) break; const f = R() < (deep ? .4 : n ? .35 : 0); this.spawn(f ? 'flit' : deep ? (R() < .72 ? 'mite' : 'gloop') : 'gloop', x + .5, f ? y + 1 : y, deep ? 2 : n ? 2 : R() < .5 ? 0 : 1); break; }
      if (!deep && green > .4 && pals < 4 && R() < .3) { const x = Math.floor(p.x + (R() < .5 ? -1 : 1) * (13 + R() * 9)); if (x > 4 && x < W - 5) { let y = w.top[x] + 5; while (y > 4 && !w.t(x, y - 1)) y--; if (w.t(x, y - 1) === A.SOIL && !w.wat(x, y)) this.spawn('pip', x + .5, y, Math.floor(R() * 3)); } }
    }
  }
  lit(x, y) { for (const k of ['lamp', 'glow', 'rose', 'bloom', 'pad']) for (const o of this.w.byKind[k] || []) if (Math.abs(o.x - x) < 7 && Math.abs(o.y - y) < 6) return true; return false; } // lamps keep trouble away
  think(c, dt) {
    const w = this.w, K = KIND[c.k], N = this.nearest(c.x, c.y); if (K.folk) return this.stroll(c, N, dt); c.t -= dt; c.hurt = Math.max(0, (c.hurt || 0) - dt); c.stun = Math.max(0, (c.stun || 0) - dt);
    if (!N || N[1] > (K.boss ? 90 : 40)) { this.cr.delete(c.id); return; } const [p, d] = N, dx = p.x - c.x, dy = p.y + .4 - c.y;
    if (c.k === 'wurm') return this.wurm(c, p, dx, dy, d, dt);
    if (!K.pal && d < 15 && !c.stun) this.bash(c, K, dx, dt, dy); const wet = w.wat(Math.floor(c.x), Math.floor(c.y + .2)) > 3;
    if (K.fly) { if (!c.stun) { const see = d < 13, tx = see ? dx : Math.sin(this.t * .7 + c.id) * 3, ty = see ? dy + Math.sin(this.t * 2.2 + c.id) * 1.3 : Math.cos(this.t * .9 + c.id) * 2, l = Math.hypot(tx, ty) || 1, v = see ? 3.9 : 1.6; c.vx += (tx / l * v - c.vx) * dt * 2.2; c.vy += (ty / l * v - c.vy) * dt * 2.6; } c.dir = Math.sign(c.vx) || 1; const q = move(w, c, dt, K.w / 2, K.h); if (q.wall) c.vx = -q.wall * 2; if (q.ground) c.vy = 2; if (q.roof) c.vy = -2; return; }
    c.vy -= (wet ? 8 : 30) * dt; if (wet) c.vy = Math.max(c.vy, -2); const see = d < 15 && Math.abs(dy) < 9;
    if (c.k === 'mite') { if (!c.stun) { if (see && c.t < 0) { c.dir = Math.sign(dx) || 1; c.t = .5 + R() * .6; } else if (!see && c.t < 0) { c.dir = -c.dir; c.t = 2 + R() * 3; } c.vx += (c.dir * (see ? 3.2 : 1.3) - c.vx) * dt * 7; } const q = move(w, c, dt, K.w / 2, K.h, { step: true }); c.on = q.ground; if (q.wall && q.ground && !c.stun) { if (see) { if (!c.hitting || R() < .25) c.vy = 9.5; } else c.dir = -c.dir; } if (wet) c.vy = 3; }
    else if (c.k === 'pip') { if (c.t < 0) { c.go = R() < .6 ? (R() < .5 ? -1 : 1) : 0; if (c.go) c.dir = c.go; c.t = .8 + R() * 2; if (c.on && c.go) c.vy = 5.5; } if (d < 1.4) { c.go = 0; c.dir = Math.sign(dx) || 1; if (c.on && R() < dt * 2) c.vy = 6; } c.vx += ((c.go || 0) * 1.5 - c.vx) * dt * 6; const q = move(w, c, dt, K.w / 2, K.h, { step: true }); c.on = q.ground; if (q.wall) c.dir = c.go = -c.dir; if (wet) c.vy = 3; }
    else { const q = move(w, c, dt, K.w / 2, K.h); c.on = q.ground; if (q.ground) { if (!c.stun) c.vx *= Math.max(0, 1 - dt * 10); c.squat = c.t < .3 ? 1 : 0; if (c.t < 0) { c.dir = see ? Math.sign(dx) || 1 : R() < .5 ? -1 : 1; c.vx = c.dir * (see ? 3.9 : 2); c.vy = see ? 8.8 + R() * 2.4 : 6.5; c.t = (see ? .75 : 1.7) + R() * .7; c.y += .01; } } if (q.wall && !q.ground) c.vx = -q.wall * 1.5; if (wet) c.vy += 16 * dt; }
    c.ground = c.on;
  }
  wurm(c, p, dx, dy, d, dt) {
    const w = this.w, inG = !!w.t(Math.floor(c.x), Math.floor(c.y)), rage = 1 + .5 * (1 - c.hp / c.max); if (c.away > 0) c.away -= dt; else if (d < 1.6) c.away = 1.5;
    { const X = Math.floor(c.x), Y = Math.floor(c.y), k = Y * W + X; if (k !== c.wk) { c.wk = k; for (const j of [-1, 0, 1]) this.pound((Y + j) * W + X, 130); } }
    let want = Math.atan2(dy + (c.away > 0 ? -14 : 0), dx * (c.away > 0 ? -.6 : 1)); const sp = 9.6 * Math.sqrt(rage), turn = (inG ? 2.5 : 1.0) * rage * dt; let da = Math.atan2(Math.sin(want - c.a), Math.cos(want - c.a)); c.a += Math.max(-turn, Math.min(turn, da)); let vx = Math.cos(c.a) * sp, vy = Math.sin(c.a) * sp; if (!inG) { vy -= 15 * dt; c.a = Math.atan2(vy - 4 * dt, vx); }
    c.vx = vx; c.vy = vy; c.x = Math.max(4, Math.min(W - 4, c.x + vx * dt)); c.y = Math.max(5, Math.min(H - 6, c.y + vy * dt)); let [px, py] = [c.x, c.y]; c.seg[0] = [c.x, c.y]; for (let i = 1; i < c.seg.length; i++) { const s = c.seg[i], L = Math.hypot(s[0] - px, s[1] - py) || 1, g = .98 - i * .03; s[0] = px + (s[0] - px) / L * g; s[1] = py + (s[1] - py) / L * g; [px, py] = s; }
  }
  turrets(dt) { for (const o of this.w.byKind.turret || []) { o.cd = (o.cd || 0) - dt; let b = null, bd = 11; for (const c of this.cr.values()) { if (KIND[c.k].pal) continue; const d = Math.hypot(c.x - o.x - .5, c.y + .3 - o.y - .58); if (d < bd && this.clear(o.x + .5, o.y + .6, c.x, c.y + .3)) { bd = d; b = c; } } if (b) { const a = Math.atan2(b.y + .3 - o.y - .58, b.x - o.x - .5); if (o.cd <= 0) { o.cd = .55; this.ev.shot({ x: o.x + .5 + Math.cos(a) * .4, y: o.y + .58 + Math.sin(a) * .4, a, d: 10, c: 2, o: o.i }); } } } }
  clear(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 7); for (let i = 1; i < n; i++) if (this.w.hitAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false; return true; }
  // ---- walls take a beating: creatures pound on thin walls and doors that stand between them and a robot
  bash(c, K, dx, dt, dy) { c.hitting = false; if (Math.abs(dx) < 1.6 && Math.abs(dy) > 1.3) { const i = Math.floor(c.x), j = Math.floor(dy > 0 ? c.y + K.h + .7 : c.y - .3); if (flat(this.w.t(i, j))) { c.hitting = true; c.bt = (c.bt ?? .4) - dt; if (c.bt <= 0) { c.bt = .8; this.pound(j * W + i, K.dmg * (.85 + R() * .4)); } return; } } const s = Math.sign(dx) || 1; for (let j = Math.floor(c.y + .1); j <= Math.floor(c.y + K.h); j++) for (const i of [Math.floor(c.x), Math.floor(c.x) + s]) { const gap = (i + .5 - c.x) * s; if (gap < 0 || gap > K.w / 2 + .5) continue; const k = j * W + i, o = this.w.objAt(i, j); if (!thin(this.w.t(i, j)) && o?.k !== 'door') continue; c.hitting = true; c.bt = (c.bt ?? .4) - dt; if (c.bt <= 0) { c.bt = .75; c.vx = -s * 2; this.pound(k, K.dmg * (.85 + R() * .4)); } return; } }
  pound(k, d) { const w = this.w, t = w.tile[k], o = thin(t) ? null : w.objAt(k % W, (k / W) | 0), S = thin(t) ? TILES[t].str : o?.k === 'door' ? OBJ.door.str : 0; if (!S) return; if (o) k = o.i; const q = this.dmg.get(k) || { d: 0 }; q.d += d; q.t = 0; q.s = S; this.dmg.set(k, q); if (q.d < S) return; this.dmg.delete(k); o ? w.removeObj(k) : w.set(k, 0, w.wall[k]); this.ev.broke(k % W, (k / W) | 0, o ? 'A creature broke a door' : `A creature broke through a ${TILES[t].name.toLowerCase()}`); }
  mend(dt) { const P = [...this.cr.values()].find(c => c.k === 'mender'); for (const [k, q] of this.dmg) { const t = this.w.tile[k]; if (!thin(t) && this.w.obj.get(k)?.k !== 'door') { this.dmg.delete(k); continue; } q.t += dt; const near = P && Math.hypot(P.x - k % W, P.y - ((k / W) | 0)) < 26; if (q.t > (near ? 3 : 12)) q.d -= q.s * dt * (near ? .25 : .07); if (q.d <= 0) this.dmg.delete(k); } } // walls recover slowly, faster with a Mender in town
  cracks() { return [...this.dmg].slice(0, 30).flatMap(([k, q]) => [k, +(q.d / q.s).toFixed(2)]); }
  // ---- townsfolk
  settle(f) { const r = f.h && this.w.room(f.h[0] + .5, f.h[1] + .5), c = this.spawn(f.k, f.h ? f.h[0] + .5 : this.w.spawn[0], f.h ? f.h[1] : this.w.spawn[1]); c.home = r?.ok ? r : null; c.v = c.home ? 0 : 1; c.t = 1; return c; }
  town(dt) {
    this.ft -= dt; if (this.ft > 0) return; this.ft = 5; const w = this.w, H_ = w.homes(), by = new Map([...this.cr.values()].filter(c => KIND[c.k].folk).map(c => [c.k, c])), used = new Set();
    for (const c of by.values()) { const r = c.home && H_.find(h => h.key === c.home.key || (Math.abs(h.x - c.home.x) < 3 && Math.abs(h.y - c.home.y) < 2)); c.home = r && !used.has(r.key) ? r : null; if (c.home) used.add(c.home.key); } const free = H_.filter(h => !used.has(h.key));
    for (const c of by.values()) { if (!c.home && free.length) c.home = free.shift(); c.v = c.home ? 0 : 1; const f = w.folk.find(f => f.k === c.k); if (f && c.home) f.h = [c.home.x, c.home.y]; }
    if (!free.length || this.night()) return; const s = this.ev.stats(), n = w.folk.length, can = { trader: true, mender: n >= 1 && (s.hull > 0 || w.day > 1), gardener: s.life >= 8, miner: s.drill >= 2, builder: n >= 3 };
    for (const k in FOLK) if (!by.has(k) && can[k]) { const h = free[0], f = { k, h: [h.x, h.y] }; w.folk.push(f); this.settle(f); this.ev.toast(`${FOLK[k].n} the ${FOLK[k].role} moved in`, 1); return; }
  }
  stroll(c, N, dt) {
    if (!N || N[1] > 60) return; const w = this.w, h = c.home, [p, d] = N, night = this.night(); c.t -= dt; c.vy -= 30 * dt; if (d < 2.1) { c.go = 0; c.dir = Math.sign(p.x - c.x) || 1; } else if (c.t < 0) { c.t = 1.2 + R() * 3; c.go = R() < .55 ? (R() < .5 ? -1 : 1) : 0; if (h) { const a = night ? h.a + .6 : h.x - 9, b = night ? h.b + .4 : h.x + 9; if (c.x < a) c.go = 1; if (c.x > b) c.go = -1; } if (c.go) c.dir = c.go; }
    if (h && night && ((c.go < 0 && c.x < h.a + .5) || (c.go > 0 && c.x > h.b + .5))) c.go = 0; c.vx += ((c.go || 0) * 1.7 - c.vx) * Math.min(1, dt * 8); const q = move(w, c, dt, .3, .92, { step: true, robot: true }); c.on = c.ground = q.ground; if (q.wall) { if (c.on && R() < .4 && !night) c.vy = 9; else c.go = c.dir = -c.dir; }
    const out = h && (Math.abs(c.x - h.x) > 15 || c.y < h.y - 5 || c.y > h.y + 9 || (night && (c.x < h.a - .2 || c.x > h.b + 1.2 || Math.abs(c.y - h.y) > 3))); c.lost = out ? (c.lost || 0) + dt : 0; if (c.lost > 7 || overlap(w, c.x, c.y, .28, .9, true) && (c.stuck = (c.stuck || 0) + dt) > 1) { c.lost = c.stuck = 0; if (h) { c.x = h.x + .5; c.y = h.y; } else { c.x = w.spawn[0]; c.y = w.spawn[1]; } c.vx = c.vy = 0; } // finds the way home when nobody is looking
  }
  // ---- beacons spread life outwards in rings
  grow(dt) {
    const w = this.w; for (const k of ['bloom', 'world']) for (const o of w.byKind[k] || []) {
      const D = OBJ[k], Rm = D.r; o.rg = (o.rg || 1) + dt * (k === 'world' ? 3.2 : 1.15) / (1 + (o.rg || 1) / Rm * .8); if (o.rg > Rm) { if (!o.rest) { o.rest = 40; } o.rg = Rm; o.rest -= dt; if (o.rest <= 0) { o.rest = 0; o.rg = 1; } if (o.rest > 0) continue; }
      const cx = o.x + D.w / 2, cy = o.y + .5, r1 = o.rg, r0 = r1 - 1.3, ry = Math.min(Rm, 22);
      for (let y = Math.max(3, Math.floor(cy - Math.min(r1, ry))); y <= Math.min(H - 2, cy + Math.min(r1, ry)); y++) for (let x = Math.max(2, Math.floor(cx - r1)); x <= Math.min(W - 3, cx + r1); x++) { const d = Math.hypot(x + .5 - cx, y + .5 - cy); if (d > r1 || d < r0) continue; const i = y * W + x, t = w.tile[i], b = w.wall[i];
        if (t === A.DUST || ((t === A.SAND || t === A.CLAY) && !w.tile[i + W]) || ((t === A.ROCK) && y >= w.top[x] - 1 && !w.tile[i + W])) w.set(i, A.SOIL, b === B.DUST ? B.SOIL : b); else if (b === B.DUST) w.set(i, t, B.SOIL); else if (t === A.ICE && y > w.top[x] - 2) { w.set(i, 0, b); w.setWater(i, 8); }
        { const u = w.obj.get(i + W); if (u && w.tile[i] === A.SOIL && /rtree|cactus/.test(u.k)) { w.removeObj(u.i); w.addObj('tree', x, y + 1, u.k === 'rtree' ? u.d : 0); } }
        if (w.tile[i] === A.SOIL && !w.tile[i + W] && !w.objAt(x, y + 1) && !w.water[i + W] && y < H - 8) { const v = R(), sky = !w.wall[(y + 2) * W + x]; if (v < .2) w.addObj('flower', x, y + 1); else if (v < .33 && sky && ![-3, -2, -1, 1, 2, 3].some(q => /tree|sapling/.test(w.objAt(x + q, y + 1)?.k || ''))) w.addObj('sapling', x, y + 1); } }
    }
    for (const o of [...(w.byKind.sapling || [])]) if (R() < dt * .03) { let h = 0; while (h < 6 && !w.t(o.x, o.y + h) && (h === 0 || !w.objAt(o.x, o.y + h))) h++; if (h >= 3) { w.removeObj(o.i); w.addObj(w.t(o.x, o.y - 1) === A.SOIL ? 'tree' : 'rtree', o.x, o.y, Math.min(h - 3, Math.floor(R() * 3))); } }
    for (const o of [...(w.byKind.tree || []), ...(w.byKind.rtree || [])]) if (o.d < 3 && R() < dt * .006) { const y = o.y + o.h; if (!w.t(o.x, y) && !w.objAt(o.x, y)) { w.removeObj(o.i); w.addObj(o.k, o.x, o.y, o.d + 1); } }
  }
  state() { const q = v => Math.round(v * 50) / 50; return [...this.cr.values()].map(c => { const a = [c.id, c.k, q(c.x), q(c.y), q(c.vx), q(c.vy), c.dir, Math.round(c.hp / c.max * 100), c.v, (c.on ? 1 : 0) | (c.squat ? 2 : 0) | (c.hurt > 0 ? 4 : 0)]; if (c.seg) a.push(c.seg.flat().map(q)); return a; }); }
  flush() { const l = this.w.log; if (!l.ed.size && !l.wa.size && !l.ob.length) return null; const m = { k: 'lg', e: [...l.ed.values()].flat(), a: [...l.wa].flat(), o: l.ob }; l.ed.clear(); l.wa.clear(); l.ob = []; return m; }
}
