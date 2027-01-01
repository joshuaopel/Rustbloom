// The live world: tiles, walls, water and objects, with change tracking and save packing.
import { W, H, A, B, TILES, WALLS, OBJ, SEA, natural, thin, flat, upright } from './data.js';
import { generate, enrich } from './worldgen.js';
export const CH = 16, CX = W / CH, CY = H / CH;
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const pipe = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());

export class World {
  constructor() { this.dirty = new Set(); this.tex = true; this.wdirty = true; this.log = null; this.onObj = null; this.ver = 0; }
  adopt(g) { Object.assign(this, { tile: g.tile, wall: g.wall, water: g.water, top: g.top, spawn: g.spawn }); this.obj = new Map(); this.occ = new Int32Array(W * H).fill(-1); this.byKind = {}; for (const [k, x, y, d, s] of g.objs) { const o = this.addObj(k, x, y, d, true); if (o && s) o.s = s; } this.all(); this.wet = new Set(); return this; }
  static make(seed) { const w = new World(); w.seed = seed; w.time = .3; w.folk = []; w.day = 1; return w.adopt(generate(seed)); }
  all() { for (let i = 0; i < CX * CY; i++) this.dirty.add(i); this.tex = this.wdirty = true; }
  t(x, y) { return x < 0 || x >= W || y < 0 ? A.CORE : y >= H ? 0 : this.tile[y * W + x]; }
  wl(x, y) { return x < 0 || x >= W || y < 0 || y >= H ? 0 : this.wall[y * W + x]; }
  wat(x, y) { return x < 0 || x >= W || y < 0 || y >= H ? 0 : this.water[y * W + x]; }
  mark(x, y) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = (x + i) >> 4, b = (y + j) >> 4; if (a >= 0 && b >= 0 && a < CX && b < CY) this.dirty.add(b * CX + a); } this.tex = true; }
  set(i, t, w) { // returns true when something changed
    const x = i % W, y = (i / W) | 0; if (this.tile[i] === t && this.wall[i] === w) return false;
    if (t && this.water[i]) { this.pushWater(i); }
    const was = this.tile[i]; this.tile[i] = t; this.wall[i] = w; this.mark(x, y); this.log?.ed.set(i, [i, t, w]);
    if (was && !t) { const up = this.objAt(x, y + 1); if (up && !OBJ[up.k].any && this.lostFloor?.(up)) this.removeObj(up.i); }
    this.stir(x, y); return true;
  }
  // ---- objects
  objAt(x, y) { if (x < 0 || y < 0 || x >= W || y >= H) return null; const a = this.occ[y * W + x]; return a < 0 ? null : this.obj.get(a); }
  addObj(k, x, y, d, quiet) { const D = OBJ[k], i = y * W + x, o = { k, x, y, i, d: d || 0, v: (x * 7919 + y * 104729) % 997 / 997 }; if (!D || this.obj.has(i)) return null; const h = D.tree ? 2 + (o.d || 0) : D.h; o.h = h; for (let a = 0; a < D.w; a++) for (let b = 0; b < h; b++) if (x + a < W && y + b < H) this.occ[(y + b) * W + x + a] = i; this.obj.set(i, o); (this.byKind[k] ||= new Set()).add(o); this.mark(x, y); if (D.w > 1) this.mark(x + D.w - 1, y + 1); if (!quiet) { this.log?.ob.push([1, k, x, y, d || 0]); } this.ver++; this.onObj?.(o, true); return o; }
  removeObj(i) { const o = this.obj.get(i); if (!o) return null; const D = OBJ[o.k]; for (let a = 0; a < D.w; a++) for (let b = 0; b < o.h; b++) { const q = (o.y + b) * W + o.x + a; if (this.occ[q] === i) this.occ[q] = -1; } this.obj.delete(i); this.byKind[o.k]?.delete(o); this.mark(o.x, o.y); if (D.w > 1) this.mark(o.x + D.w - 1, o.y + 1); this.log?.ob.push([0, i]); this.ver++; this.onObj?.(o, false); return o; }
  fits(k, x, y) { // can this object stand here?
    const D = OBJ[k], h = D.h; for (let a = 0; a < D.w; a++) { for (let b = 0; b < h; b++) if (this.t(x + a, y + b) || this.objAt(x + a, y + b)) { const o = this.objAt(x + a, y + b); if (this.t(x + a, y + b) || !OBJ[o.k].tiny) return false; } if (!D.any && (!this.t(x + a, y - 1) || upright(this.t(x + a, y - 1)))) return false; }
    if (k === 'sapling' && ![A.DUST, A.SOIL, A.SAND].includes(this.t(x, y - 1))) return false;
    return !D.any || !!(this.t(x, y - 1) || this.t(x, y + 1) || this.t(x - 1, y) || this.t(x + 1, y) || this.wl(x, y) || ['platform'].some(q => this.objAt(x - 1, y)?.k === q || this.objAt(x + 1, y)?.k === q));
  }
  // Is this exact point inside something solid? Thin walls and doors only fill the middle of their tile.
  hitAt(px, py) { const x = Math.floor(px), y = Math.floor(py), t = this.t(x, y), m = Math.abs(px - x - .5); if (t) return !thin(t) || (flat(t) ? py - y > .72 || (m < .16 && this.stub(x, y)) : m < .16); const o = this.objAt(x, y); return !!(o && o.k === 'door' && !o.open && m < .14); }
  // Where a floor lies on top of a thin wall or door, the wall carries on up to meet it.
  stub(x, y) { const b = this.t(x, y - 1); return upright(b) ? b : this.objAt(x, y - 1)?.k === 'door' ? -1 : 0; }
  // Looks over the room around a point: closed in, backdrop, door, light, table, chair.
  room(px, py) {
    let x0 = Math.floor(px); const y0 = Math.floor(py), edge = x => upright(this.t(x, y0)) || this.objAt(x, y0)?.k === 'door'; if (edge(x0)) x0 += px - x0 < .5 ? -1 : 1; const seen = new Set(), q = [[x0, y0]], r = { closed: true, door: 0, light: 0, table: 0, chair: 0, size: 0 }; if (this.t(x0, y0) || !WALLS[this.wl(x0, y0)]?.built) return null;
    while (q.length) { const [x, y] = q.pop(), k = y * W + x; if (seen.has(k)) continue; const t = this.t(x, y); if (t) { if (TILES[t].light) r.light = 1; continue; } const o = this.objAt(x, y); if (o) { if (o.k === 'door') { r.door = 1; continue; } if (/lamp|glow|rose/.test(o.k)) r.light = 1; if (o.k === 'table' || o.k === 'chair') r[o.k] = 1; } if (!WALLS[this.wl(x, y)]?.built) { r.closed = false; continue; } seen.add(k); if (seen.size > 320) { r.closed = false; break; } q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    r.size = seen.size; r.key = Math.min(...seen); let y = y0; while (seen.has((y - 1) * W + x0)) y--; r.x = x0; r.y = y; let a = x0, b = x0; while (seen.has(y * W + a - 1)) a--; while (seen.has(y * W + b + 1)) b++; r.a = a; r.b = b; r.ok = !!(r.closed && r.door && r.light && r.table && r.chair && r.size > 11); return r;
  }
  homes() { const m = new Map(); for (const o of this.byKind.table || []) { const r = this.room(o.x + .5, o.y + .5); if (r?.ok && !m.has(r.key)) m.set(r.key, r); } return [...m.values()]; }
  solidAt(x, y) { if (this.t(x, y)) return true; const o = this.objAt(x, y); return !!(o && o.k === 'door' && !o.open); }
  // ---- water: a small cellular flow, run only where something moved. The host runs it.
  stir(x, y) { if (!this.wet) return; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.wat(x + a, y + b)) this.wet.add((y + b) * W + x + a); }
  setWater(i, v) { if (this.water[i] === v) return; this.water[i] = v; this.wdirty = true; this.log?.wa.set(i, v); this.stir(i % W, (i / W) | 0); if (v) this.wet.add(i); }
  pushWater(i) { const v = this.water[i]; this.water[i] = 0; this.wdirty = true; this.log?.wa.set(i, 0); for (const d of [W, 1, -1]) { const j = i + d; if (!this.tile[j] && this.water[j] < 8) { this.setWater(j, Math.min(8, this.water[j] + v)); break; } } }
  flow() {
    if (!this.wet.size) return; const todo = [...this.wet].sort((a, b) => a - b).slice(0, 700); for (const i of todo) this.wet.delete(i);
    for (const i of todo) {
      let v = this.water[i]; if (!v || this.tile[i]) continue; const d = i - W;
      if (d >= 0 && !this.tile[d] && this.water[d] < 8) { const m = Math.min(v, 8 - this.water[d]); this.setWater(d, this.water[d] + m); v -= m; this.setWater(i, v); if (!v) continue; }
      const s = Math.random() < .5 ? 1 : -1; for (const k of [s, -s]) { const j = i + k; if (this.tile[j]) continue; const u = this.water[j]; if (u < v - 1) { const m = (v - u) >> 1; this.setWater(j, u + m); v -= m; this.setWater(i, v); } else if (v === 1 && u === 0 && Math.random() < .04) { this.setWater(i, 0); v = 0; break; } }
    }
  }
  // ---- how alive the planet is: living columns on the surface
  // A column counts as alive with soil or open water on top, dead with bare ground, and not at all where there is only a shaft or a building.
  col(x) { const t0 = this.top[x]; for (let y = Math.min(H - 2, t0 + 6); y > Math.max(3, t0 - 12); y--) { const i = y * W + x, t = this.tile[i]; if (this.water[i] > 2) return 1; if (t === A.SOIL) return 1; if (t === A.DUST || t === A.ICE || t === A.SAND || t === A.CLAY || (t === A.ROCK && y > t0 - 3)) return 0; if (natural(t)) return -1; } return -1; }
  life() { let n = 0, m = 0; for (let x = 2; x < W - 2; x++) { const c = this.col(x); if (c >= 0) { m++; n += c; } } return m ? Math.min(100, n / m * 101.5) : 0; }
  lifeNear(x) { let n = 0, m = 0; for (let k = -12; k <= 12; k += 2) { const c = this.col(Math.min(W - 3, Math.max(2, Math.round(x + k)))); if (c >= 0) { m++; n += c; } } return m ? n / m : 0; }
  // ---- saving and sending
  async pack() { const n = W * H, u = new Uint8Array(n * 3 + W * 2); u.set(this.tile); u.set(this.wall, n); u.set(this.water, n * 2); u.set(new Uint8Array(this.top.buffer.slice(0)), n * 3); return { v: 2, f: this.folk || [], day: this.day || 1, seed: this.seed, time: this.time, spawn: this.spawn, a: b64(await pipe(u, new CompressionStream('deflate-raw'))), o: [...this.obj.values()].map(o => o.s ? [o.k, o.x, o.y, o.d, o.s] : o.d ? [o.k, o.x, o.y, o.d] : [o.k, o.x, o.y]) }; }
  static async unpack(p) { const u = await pipe(unb64(p.a), new DecompressionStream('deflate-raw')), n = W * H, w = new World(); w.seed = p.seed; w.time = p.time; w.folk = Array.isArray(p.f) ? p.f : []; w.day = p.day || 1; const g = ({ tile: u.slice(0, n), wall: u.slice(n, n * 2), water: u.slice(n * 2, n * 3), top: new Int16Array(u.slice(n * 3, n * 3 + W * 2).buffer), objs: p.o, spawn: p.spawn }); return w.adopt(p.v >= 2 ? g : enrich(g, p.seed || 1)); }
}

// ---- light: colour and daylight spread through a window of tiles around the camera
export const LW = 96, LH = 72;
export class Light {
  constructor() { const n = LW * LH; this.v = new Float32Array(n * 4); this.k = new Float32Array(n); this.out = new Uint8Array(n * 4); this.x0 = 0; this.y0 = 0; }
  run(w, cx, cy, lamps) {
    const { v, k, out } = this, x0 = this.x0 = Math.round(cx - LW / 2), y0 = this.y0 = Math.round(cy - LH / 2); v.fill(0);
    for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) {
      const x = x0 + i, y = y0 + j, q = j * LW + i, p = q * 4; if (x < 0 || x >= W || y < 0) { k[q] = .3; continue; } if (y >= H) { k[q] = .94; v[p + 3] = 1; continue; }
      const c = y * W + x, t = w.tile[c], T = TILES[t], wa = w.wall[c], clear = !t || T.clear; k[q] = clear ? (w.water[c] > 2 ? .86 : .915) : .56;
      if (clear && (!wa || wa === B.GLASS)) v[p + 3] = 1;
      if (t && T.light) { v[p] = T.light[0]; v[p + 1] = T.light[1]; v[p + 2] = T.light[2]; }
      const o = w.occ[c]; if (o >= 0) { const ob = w.obj.get(o), L = ob && OBJ[ob.k].light; if (L) { const D = OBJ[ob.k]; if (x === ob.x + (D.w >> 1) && y === ob.y + (D.h >> 1)) { v[p] = Math.max(v[p], L[0]); v[p + 1] = Math.max(v[p + 1], L[1]); v[p + 2] = Math.max(v[p + 2], L[2]); } } }
    }
    for (const l of lamps) { const fx = l[0] - x0 - .5, fy = l[1] - y0 - .5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, s = fy - j; for (const [a, b, m] of [[0, 0, (1 - u) * (1 - s)], [1, 0, u * (1 - s)], [0, 1, (1 - u) * s], [1, 1, u * s]]) { const X = i + a, Y = j + b; if (X < 1 || Y < 1 || X >= LW - 1 || Y >= LH - 1) continue; const p = (Y * LW + X) * 4, g = .62 + .38 * m; if (k[Y * LW + X] < .6 && m < .5) continue; for (let c = 0; c < 3; c++) v[p + c] = Math.max(v[p + c], l[2 + c] * g); } }
    const D = Math.SQRT2;
    for (let it = 0; it < 2; it++) {
      for (let j = 1; j < LH; j++) for (let i = 1; i < LW - 1; i++) { const q = j * LW + i, a = k[q], b = a * (a > .8 ? .965 : .78), p = q * 4, n = p - LW * 4; for (let c = 0; c < 4; c++) { let m = v[p + c]; const e = v[p - 4 + c] * a, f = v[n + c] * a, g = v[n - 4 + c] * b, h = v[n + 4 + c] * b; if (e > m) m = e; if (f > m) m = f; if (g > m) m = g; if (h > m) m = h; v[p + c] = m; } }
      for (let j = LH - 2; j >= 0; j--) for (let i = LW - 2; i > 0; i--) { const q = j * LW + i, a = k[q], b = a * (a > .8 ? .965 : .78), p = q * 4, n = p + LW * 4; for (let c = 0; c < 4; c++) { let m = v[p + c]; const e = v[p + 4 + c] * a, f = v[n + c] * a, g = v[n + 4 + c] * b, h = v[n - 4 + c] * b; if (e > m) m = e; if (f > m) m = f; if (g > m) m = g; if (h > m) m = h; v[p + c] = m; } }
    }
    for (let i = 0; i < out.length; i++) { const z = v[i]; out[i] = z <= .002 ? 0 : Math.min(255, Math.sqrt(z * .5) * 255); }
  }
  at(x, y) { const i = Math.floor(x) - this.x0, j = Math.floor(y) - this.y0; if (i < 0 || j < 0 || i >= LW || j >= LH) return 0; const p = (j * LW + i) * 4, v = this.v; return Math.max(v[p], v[p + 1], v[p + 2]) + v[p + 3]; }
}
