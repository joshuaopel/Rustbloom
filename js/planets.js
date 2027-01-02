// Saved planets. Each one has its own slot, name and invite code, so starting a new one never replaces another.
import { W, H, TILES, WALLS, OBJ, ITEMS, FOLK } from './data.js';
import { World } from './world.js';
export const MAX = 12;
const A = ['Rusty', 'Copper', 'Dusty', 'Amber', 'Cozy', 'Mellow', 'Sunny', 'Lucky', 'Tiny', 'Brave'], B = ['Hollow', 'Reach', 'Meadow', 'Basin', 'Ridge', 'Haven', 'Drift', 'Garden', 'Valley', 'Crater'], any = l => l[Math.floor(Math.random() * l.length)], text = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, '').trim().slice(0, n) : '';
export class Planets {
  constructor(store) {
    this.store = store; const old = store.get('world');
    if (!this.list().length && old?.a && !store.get('moved')) { const p = { ...this.blank('My first planet'), day: old.day || 1, at: Date.now() }; if (store.set('p.' + p.id, old)) { this.put(p); store.set('cur', p.id); } } store.set('moved', 1);
  }
  list() { const l = this.store.get('planets'); return Array.isArray(l) ? l.filter(p => p && typeof p.id === 'string') : []; }
  blank(name) { const used = new Set(this.list().map(p => p.name)); for (let i = 0; !name && i < 40; i++) { const n = any(A) + ' ' + any(B); if (!used.has(n)) name = n; } return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || 'New planet', day: 1, life: 0, at: 0, code: '', pad: null, with: [] }; }
  put(p) { const l = this.list(), i = l.findIndex(q => q.id === p.id); i < 0 ? l.push(p) : l[i] = p; return this.store.set('planets', l); }
  // The world goes in first: if the browser has no room, the last good save stays as it was.
  save(p, packed) { if (p.gone) return true; if (!this.store.set('p.' + p.id, packed)) return false; this.store.set('cur', p.id); return this.put(p); }
  async open(id) { const p = this.list().find(q => q.id === id), raw = p && this.store.get('p.' + id); if (!raw?.a) throw Error('missing'); return [p, await World.unpack(raw)]; }
  async current() { const l = this.list(); if (!l.length) return null; const id = this.store.get('cur'), p = l.find(q => q.id === id) || l.sort((a, b) => b.at - a.at)[0]; return this.open(p.id); }
  remove(p) { p.gone = true; this.store.del('p.' + p.id); this.store.set('planets', this.list().filter(q => q.id !== p.id)); }
  // ---- backup files
  file(p) { const w = this.store.get('p.' + p.id); return w && new File([JSON.stringify({ rustbloom: 1, name: p.name, day: p.day, life: p.life, w })], `Rustbloom ${p.name.replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ +/g, ' ').trim() || 'planet'}.json`, { type: 'application/json' }); }
  async read(file) { // files can come from anywhere, so everything in them is checked
    if (file.size > 4e6) throw Error('That file is too big to be a planet'); let d; try { d = JSON.parse(await file.text()); } catch { } const r = d?.w; if (d?.rustbloom !== 1 || typeof r?.a !== 'string' || !Array.isArray(r.o) || !Array.isArray(r.spawn)) throw Error('That is not a Rustbloom planet');
    const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), int = (n, m) => Number.isInteger(n) && n >= 0 && n < m, slots = s => Array.isArray(s) && s.length <= 60 && s.every(q => q === null || Array.isArray(q) && own(ITEMS, q[0]) && Number.isInteger(q[1]) && q[1] > 0 && q[1] <= 9999);
    const w = { v: r.v === 1 || !r.v ? 1 : 2, seed: +r.seed || 1, time: Math.min(1, Math.max(0, +r.time || 0)), day: Math.max(1, r.day | 0), spawn: [+r.spawn[0], +r.spawn[1]], a: r.a, f: (Array.isArray(r.f) ? r.f : []).filter(f => f && own(FOLK, f.k)), o: r.o.slice(0, 40000).filter(q => Array.isArray(q) && own(OBJ, q[0]) && int(q[1], W) && int(q[2], H) && (!q[4] || slots(q[4]))) };
    let t; try { t = await World.unpack(structuredClone(w)); } catch { throw Error('That planet file is damaged'); } if (t.tile.length !== W * H || t.wall.length !== W * H || t.water.length !== W * H || t.top.length !== W || !(w.spawn[0] > 1 && w.spawn[0] < W - 2 && w.spawn[1] > 1 && w.spawn[1] < H) || t.tile.some(q => q && !TILES[q]) || t.wall.some(q => q && !WALLS[q])) throw Error('That planet file is damaged');
    const p = { ...this.blank(text(d.name, 20) || undefined), day: w.day, life: Math.min(100, Math.max(0, +d.life || 0)), at: Date.now() }; if (!this.save(p, w)) throw Error('This browser has no room left for another planet'); return p;
  }
  clean(s) { return text(s, 20); }
}
export const when = t => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5 + .01); return !t ? 'not played yet' : d < 1 ? 'played today' : d < 2 ? 'played yesterday' : d < 14 ? `played ${d} days ago` : 'played ' + new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
export const about = p => `Day ${p.day || 1}, ${Math.floor(p.life || 0)}% alive, ${when(p.at)}`;
