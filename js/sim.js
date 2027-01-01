// The host's side of the world: physics for bodies, creatures, growth, turrets and the Wurm.
import { W, H, SEA, A, B, TILES, WALLS, OBJ } from './data.js';
export const KIND = {
  gloop: { hp: 22, dmg: 9, w: .8, h: .68, loot: [['gel', 1, 2, 1], ['seed', 1, 1, .15]] }, mite: { hp: 30, dmg: 12, w: .8, h: .5, loot: [['copper', 1, 3, .6], ['scrap', 1, 3, .5], ['iron', 1, 2, .3], ['gel', 1, 1, .3]] },
  flit: { hp: 18, dmg: 10, w: .5, h: .5, fly: 1, loot: [['cap', 1, 1, .5], ['seed', 1, 1, .3], ['gel', 1, 1, .3]] }, pip: { hp: 1e9, dmg: 0, w: .4, h: .5, pal: 1, loot: [] }, wurm: { hp: 560, dmg: 20, w: 1.4, h: 1.4, boss: 1, loot: [] },
};
export const overlap = (w, x, y, hw, h, robot) => { for (let j = Math.floor(y + .001); j <= Math.floor(y + h - .001); j++) for (let i = Math.floor(x - hw + .001); i <= Math.floor(x + hw - .001); i++) if (w.t(i, j)) return true; else { const o = w.objAt(i, j); if (o && o.k === 'door' && !(robot && o.open)) return true; } return false; };
// moves a body through the tiles. b: {x, y (feet), vx, vy}. Returns what it touched.
export function move(w, b, dt, hw, h, o = {}) {
  const r = { ground: false, wall: 0, roof: false }, n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * dt / .3)), q = dt / n;
  for (let k = 0; k < n; k++) {
    let nx = b.x + b.vx * q; if (!overlap(w, nx, b.y, hw, h, o.robot)) b.x = nx; else { const up = o.step && (b.vy <= .5) && !overlap(w, nx, b.y + 1.02, hw, h, o.robot) && !overlap(w, b.x, b.y + 1.02, hw, h, o.robot) && (b.on || overlap(w, b.x, b.y - .12, hw, .1, o.robot)); if (up) { const y0 = b.y; b.y = Math.floor(b.y + .05) + 1.001; b.x = nx; b.stepped = (b.stepped || 0) + b.y - y0; if (b.vy < 0) b.vy = 0; r.ground = true; } else { r.wall = Math.sign(b.vx); b.x = b.vx > 0 ? Math.floor(b.x + hw + .0005) + 1 - hw - .0005 : Math.floor(b.x - hw - .0005) + hw + .0005; if (overlap(w, b.x, b.y, hw, h, o.robot)) b.x = nx - b.vx * q; b.vx = 0; } }
    const ny = b.y + b.vy * q; let hit = overlap(w, b.x, ny, hw, h, o.robot), pf = false;
    if (!hit && b.vy <= 0 && !o.drop) { const c = Math.floor(ny - .005); if (b.y >= c + .999) for (let i = Math.floor(b.x - hw); i <= Math.floor(b.x + hw); i++) { const p = w.objAt(i, c); if (p && p.k === 'platform' && ny <= c + 1) { pf = true; hit = true; b.y = c + 1; } } }
    if (!hit) b.y = ny; else { if (b.vy < 0) { r.ground = true; if (!pf) b.y = Math.floor(b.y + .0005); if (overlap(w, b.x, b.y, hw, h, o.robot)) b.y += .001; r.hit = -b.vy; } else { r.roof = true; } b.vy = 0; }
  }
  return r;
}
const R = Math.random, pick = a => a[Math.floor(R() * a.length)];
export class Sim {
  constructor(w, ev) { this.w = w; this.ev = ev; this.cr = new Map(); this.id = 1; this.t = 0; this.sp = 0; this.players = new Map(); this.wt = 0; this.gt = 0; w.log = { ed: new Map(), wa: new Map(), ob: [] }; w.lostFloor = o => o.k !== 'lander'; }
  spawn(k, x, y, v = 0) { const K = KIND[k], c = { id: this.id++, k, x, y, vx: 0, vy: 0, dir: R() < .5 ? -1 : 1, hp: K.hp, max: K.hp, v, t: R() * 3, by: new Set() }; this.cr.set(c.id, c); return c; }
  nearest(x, y, far = 99) { let b = null, d = far; for (const p of this.players.values()) { if (p.dead) continue; const q = Math.hypot(p.x - x, p.y + .5 - y); if (q < d) { d = q; b = p; } } return b && [b, d]; }
  hit(id, dmg, kx, ky, by) { const c = this.cr.get(id); if (!c || KIND[c.k].pal || !(dmg > 0)) return; dmg = Math.min(dmg, 60); c.hp -= dmg; c.by.add(by); c.hurt = .2; if (!KIND[c.k].boss) { c.vx += kx * 5; c.vy = Math.max(c.vy, 3.5) * (ky >= 0 ? 1 : .4); c.stun = .25; } if (c.hp <= 0) this.die(c); }
  die(c) { this.cr.delete(c.id); const items = []; if (c.k === 'wurm') { for (const p of this.players.values()) this.ev.loot(p.id, [['heart', 1], ['prism', 6], ['cobalt', 8], ['gold', 8]], c.x, c.y, 'wurm'); this.ev.toast('The Wurm is beaten. It left a heart behind'); return; } for (const [k, a, b, p] of KIND[c.k].loot) if (R() < p) items.push([k, a + Math.floor(R() * (b - a + 1))]); for (const id of c.by) this.ev.loot(id, items, c.x, c.y + .3, c.k); if (!c.by.size) this.ev.loot(0, [], c.x, c.y, c.k); }
  lure(p) { for (const c of this.cr.values()) if (c.k === 'wurm') return false; const c = this.spawn('wurm', p.x + (R() < .5 ? -1 : 1) * 14, Math.max(6, p.y - 20)); c.hp = c.max = KIND.wurm.hp + 320 * (this.players.size - 1); c.seg = Array.from({ length: 14 }, (_, i) => [c.x, c.y - i * .9]); c.a = 1.5; this.ev.toast('The ground is shaking. The Wurm is coming'); return true; }
  night() { return Math.sin(this.w.time * Math.PI * 2) < -.05; }
  tick(dt) {
    const w = this.w; this.t += dt; w.time = (w.time + dt / (Math.sin(w.time * Math.PI * 2) > 0 ? 620 : 380)) % 1;
    this.wt += dt; if (this.wt > .1) { this.wt = 0; w.flow(); } this.gt += dt; if (this.gt > .25) { this.grow(this.gt); this.gt = 0; } this.sp += dt; if (this.sp > .8) { this.sp = 0; this.populate(); }
    for (const c of this.cr.values()) this.think(c, dt); this.turrets(dt);
  }
  populate() {
    const w = this.w, n = this.night(); for (const p of this.players.values()) {
      if (p.dead) continue; let near = 0, pals = 0; for (const c of this.cr.values()) if (Math.hypot(c.x - p.x, c.y - p.y) < 34) KIND[c.k].pal ? pals++ : near++;
      const X = Math.floor(p.x), deep = p.y < w.top[Math.min(W - 1, Math.max(0, X))] - 7, cap = deep ? 4 : n ? 5 : 2; const green = w.lifeNear(p.x);
      if (near < cap && R() < (deep ? .38 : n ? .5 : .24) && this.t > 12) for (let k = 0; k < 14; k++) { const s = R() < .5 ? -1 : 1, x = Math.floor(p.x + s * (deep ? 11 + R() * 11 : 15 + R() * 9)); let y = deep ? Math.floor(p.y + (R() - .5) * 22) : w.top[Math.min(W - 1, Math.max(0, x))] + 5; if (x < 4 || x > W - 5 || y < 4) continue; while (y > 4 && !w.t(x, y - 1)) y--; if (w.t(x, y) || w.t(x, y + 1) || WALLS[w.wl(x, y)]?.built || w.wat(x, y)) continue; if (this.nearest(x, y, 10)) continue; if (this.lit(x, y)) break; if (!deep && !n && green > .55) break; const f = R() < (deep ? .4 : n ? .35 : 0); this.spawn(f ? 'flit' : deep ? (R() < .72 ? 'mite' : 'gloop') : 'gloop', x + .5, f ? y + 1 : y, deep ? 2 : n ? 2 : R() < .5 ? 0 : 1); break; }
      if (!deep && green > .4 && pals < 4 && R() < .3) { const x = Math.floor(p.x + (R() < .5 ? -1 : 1) * (13 + R() * 9)); if (x > 4 && x < W - 5) { let y = w.top[x] + 5; while (y > 4 && !w.t(x, y - 1)) y--; if (w.t(x, y - 1) === A.SOIL && !w.wat(x, y)) this.spawn('pip', x + .5, y, Math.floor(R() * 3)); } }
    }
  }
  lit(x, y) { for (const k of ['lamp', 'glow', 'rose', 'bloom', 'pad']) for (const o of this.w.byKind[k] || []) if (Math.abs(o.x - x) < 7 && Math.abs(o.y - y) < 6) return true; return false; } // lamps keep trouble away
  think(c, dt) {
    const w = this.w, K = KIND[c.k], N = this.nearest(c.x, c.y); c.t -= dt; c.hurt = Math.max(0, (c.hurt || 0) - dt); c.stun = Math.max(0, (c.stun || 0) - dt);
    if (!N || N[1] > (K.boss ? 90 : 40)) { this.cr.delete(c.id); return; } const [p, d] = N, dx = p.x - c.x, dy = p.y + .4 - c.y;
    if (c.k === 'wurm') return this.wurm(c, p, dx, dy, d, dt);
    const wet = w.wat(Math.floor(c.x), Math.floor(c.y + .2)) > 3;
    if (K.fly) { if (!c.stun) { const see = d < 13, tx = see ? dx : Math.sin(this.t * .7 + c.id) * 3, ty = see ? dy + Math.sin(this.t * 2.2 + c.id) * 1.3 : Math.cos(this.t * .9 + c.id) * 2, l = Math.hypot(tx, ty) || 1, v = see ? 3.9 : 1.6; c.vx += (tx / l * v - c.vx) * dt * 2.2; c.vy += (ty / l * v - c.vy) * dt * 2.6; } c.dir = Math.sign(c.vx) || 1; const q = move(w, c, dt, K.w / 2, K.h); if (q.wall) c.vx = -q.wall * 2; if (q.ground) c.vy = 2; if (q.roof) c.vy = -2; return; }
    c.vy -= (wet ? 8 : 30) * dt; if (wet) c.vy = Math.max(c.vy, -2); const see = d < 15 && Math.abs(dy) < 9;
    if (c.k === 'mite') { if (!c.stun) { if (see && c.t < 0) { c.dir = Math.sign(dx) || 1; c.t = .5 + R() * .6; } else if (!see && c.t < 0) { c.dir = -c.dir; c.t = 2 + R() * 3; } c.vx += (c.dir * (see ? 3.2 : 1.3) - c.vx) * dt * 7; } const q = move(w, c, dt, K.w / 2, K.h, { step: true }); c.on = q.ground; if (q.wall && q.ground && !c.stun) { if (see) c.vy = 9.5; else c.dir = -c.dir; } if (wet) c.vy = 3; }
    else if (c.k === 'pip') { if (c.t < 0) { c.go = R() < .6 ? (R() < .5 ? -1 : 1) : 0; if (c.go) c.dir = c.go; c.t = .8 + R() * 2; if (c.on && c.go) c.vy = 5.5; } if (d < 1.4) { c.go = 0; c.dir = Math.sign(dx) || 1; if (c.on && R() < dt * 2) c.vy = 6; } c.vx += ((c.go || 0) * 1.5 - c.vx) * dt * 6; const q = move(w, c, dt, K.w / 2, K.h, { step: true }); c.on = q.ground; if (q.wall) c.dir = c.go = -c.dir; if (wet) c.vy = 3; }
    else { const q = move(w, c, dt, K.w / 2, K.h); c.on = q.ground; if (q.ground) { if (!c.stun) c.vx *= Math.max(0, 1 - dt * 10); c.squat = c.t < .3 ? 1 : 0; if (c.t < 0) { c.dir = see ? Math.sign(dx) || 1 : R() < .5 ? -1 : 1; c.vx = c.dir * (see ? 3.9 : 2); c.vy = see ? 8.8 + R() * 2.4 : 6.5; c.t = (see ? .75 : 1.7) + R() * .7; c.y += .01; } } if (q.wall && !q.ground) c.vx = -q.wall * 1.5; if (wet) c.vy += 16 * dt; }
    c.ground = c.on;
  }
  wurm(c, p, dx, dy, d, dt) {
    const w = this.w, inG = !!w.t(Math.floor(c.x), Math.floor(c.y)), rage = 1 + .5 * (1 - c.hp / c.max); if (c.away > 0) c.away -= dt; else if (d < 1.6) c.away = 1.5;
    let want = Math.atan2(dy + (c.away > 0 ? -14 : 0), dx * (c.away > 0 ? -.6 : 1)); const sp = 9.6 * Math.sqrt(rage), turn = (inG ? 2.5 : 1.0) * rage * dt; let da = Math.atan2(Math.sin(want - c.a), Math.cos(want - c.a)); c.a += Math.max(-turn, Math.min(turn, da)); let vx = Math.cos(c.a) * sp, vy = Math.sin(c.a) * sp; if (!inG) { vy -= 15 * dt; c.a = Math.atan2(vy - 4 * dt, vx); }
    c.vx = vx; c.vy = vy; c.x = Math.max(4, Math.min(W - 4, c.x + vx * dt)); c.y = Math.max(5, Math.min(H - 6, c.y + vy * dt)); let [px, py] = [c.x, c.y]; c.seg[0] = [c.x, c.y]; for (let i = 1; i < c.seg.length; i++) { const s = c.seg[i], L = Math.hypot(s[0] - px, s[1] - py) || 1, g = .98 - i * .03; s[0] = px + (s[0] - px) / L * g; s[1] = py + (s[1] - py) / L * g; [px, py] = s; }
  }
  turrets(dt) { for (const o of this.w.byKind.turret || []) { o.cd = (o.cd || 0) - dt; let b = null, bd = 11; for (const c of this.cr.values()) { if (KIND[c.k].pal) continue; const d = Math.hypot(c.x - o.x - .5, c.y + .3 - o.y - .58); if (d < bd && this.clear(o.x + .5, o.y + .6, c.x, c.y + .3)) { bd = d; b = c; } } if (b) { const a = Math.atan2(b.y + .3 - o.y - .58, b.x - o.x - .5); if (o.cd <= 0) { o.cd = .55; this.ev.shot({ x: o.x + .5 + Math.cos(a) * .4, y: o.y + .58 + Math.sin(a) * .4, a, d: 10, c: 2, o: o.i }); } } } }
  clear(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3); for (let i = 1; i < n; i++) if (this.w.solidAt(Math.floor(x0 + (x1 - x0) * i / n), Math.floor(y0 + (y1 - y0) * i / n))) return false; return true; }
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
