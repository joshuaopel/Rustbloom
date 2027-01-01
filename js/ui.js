// Menus, bag, crafting and everything drawn over the game.
import { ITEMS, RECIPES, GEAR, GOALS, CATS, STATION } from './data.js';
export const $ = id => document.getElementById(id);
let sheet = null; export const SHEET = [...Object.keys(ITEMS), 'hull', 'jet', 'head'];
export const setSheet = s => { sheet = s; };
export function icon(el, id) { if (!sheet || !id) { el.style.backgroundImage = 'none'; return el; } const i = SHEET.indexOf(id), x = i % sheet.cols, y = Math.floor(i / sheet.cols); el.style.backgroundImage = `url(${sheet.url})`; el.style.backgroundSize = `${sheet.cols * 100}% ${sheet.rows * 100}%`; el.style.backgroundPosition = `${x / (sheet.cols - 1) * 100}% ${y / (sheet.rows - 1) * 100}%`; return el; }
const ic = id => { const s = document.createElement('span'); s.className = 'ic'; return icon(s, id); }, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
export function slotEl(s) { const b = el('button', 'slot'); if (s) { b.append(ic(s.id)); if (s.n > 1) b.append(el('b', '', s.n)); b.setAttribute('aria-label', ITEMS[s.id].n + (s.n > 1 ? ', ' + s.n : '')); } else b.setAttribute('aria-label', 'Empty'); return b; }
export class UI {
  constructor(g) { this.g = g; this.tab = 'craft'; this.cat = 'All'; this.pick = -1; this.box = null; this.fl = []; for (const b of document.querySelectorAll('.tabs [data-t]')) b.onclick = () => { this.tab = b.dataset.t; g.sfx('tap'); this.bag(); }; $('shut').onclick = () => this.close(); }
  // ---- hotbar
  bar() { const g = this.g, b = $('bar'); b.replaceChildren(); g.me.inv.slice(0, 7).forEach((s, i) => { const e = slotEl(s); if (i === g.me.sel) e.classList.add('on'); e.onpointerdown = ev => { ev.stopPropagation(); ev.preventDefault(); g.select(i); }; b.append(e); }); const bag = el('button', 'slot'); bag.id = 'bagb'; bag.setAttribute('aria-label', 'Bag and crafting'); bag.innerHTML = '<svg style="margin:auto" width="26" height="26" viewBox="0 0 24 24"><path d="M6 9h12l1.500 11h-15zM9 9V7a3 3 0 0 1 6 0v2M9.500 14h5"/></svg>'; if (this.fresh()) bag.classList.add('hot'); bag.onpointerdown = ev => { ev.stopPropagation(); ev.preventDefault(); this.toggle(); }; b.append(bag); const h = g.hand(); icon($('rpi'), h?.id); this.names(h); }
  names(h) { const e = $('held'); e.textContent = h ? ITEMS[h.id].n : ''; e.style.opacity = 1; clearTimeout(this.ht); this.ht = setTimeout(() => { e.style.opacity = 0; }, 1400); }
  cost(r) { return Array.isArray(r[2]) ? r[2][this.g.me.gear[r[0]]] : r[2]; }
  can(r) { const c = this.cost(r); if (!c) return false; if (r[3] && !this.g.at(r[3])) return false; for (const k in c) if (this.g.count(k) < c[k]) return false; return true; }
  fresh() { const g = this.g; return RECIPES.some(r => (GEAR[r[0]] || /drill|blade|gun|fab|bloom|bench|smelt/.test(r[0])) && !(/fab|bench|smelt/.test(r[0]) && g.near(r[0])) && !(/drill/.test(r[0]) && g.drillTier() >= +r[0][5]) && !(/blade|gun/.test(r[0]) && g.raw(r[0])) && this.can(r)); }
  // ---- bag and crafting
  toggle(t) { if ($('bag').hidden) { if (t) this.tab = t; $('bag').hidden = false; this.g.sfx('tap'); this.bag(); } else this.close(); }
  close() { $('bag').hidden = true; this.pick = -1; this.box = null; }
  locker(o) { this.box = o; this.tab = 'inv'; $('bag').hidden = false; this.g.sfx('tap'); this.bag(); }
  get open() { return !$('bag').hidden || !$('dlg').hidden; }
  bag() { if ($('bag').hidden) return; for (const b of document.querySelectorAll('.tabs [data-t]')) b.setAttribute('aria-pressed', b.dataset.t === this.tab); $('pcraft').hidden = this.tab !== 'craft'; $('pinv').hidden = this.tab !== 'inv'; $('cats').hidden = this.tab !== 'craft'; this.tab === 'craft' ? this.craft() : this.inv(); }
  craft() {
    const g = this.g, L = $('recs'), rows = RECIPES.filter(r => { if (GEAR[r[0]]) return this.cost(r); if (/drill/.test(r[0])) return g.drillTier() + 1 === +r[0][5]; if (/blade|gun/.test(r[0]) && g.raw(r[0])) return false; return true; }).map((r, i) => ({ r, ok: this.can(r), i, lock: r[3] && !g.at(r[3]) })).filter(q => this.cat === 'All' || CATS[this.cat](q.r[0])); rows.sort((a, b) => b.ok - a.ok || a.lock - b.lock || a.i - b.i); $('cats').replaceChildren(...['All', ...Object.keys(CATS)].map(c => { const b = el('button', '', c); b.setAttribute('aria-pressed', c === this.cat); b.onclick = () => { this.cat = c; g.sfx('tap'); $('pcraft').scrollTop = 0; this.craft(); }; return b; })); const keep = $('pcraft').scrollTop;
    L.replaceChildren(...rows.map(({ r, ok, lock }) => { const d = el('div', 'rec'), G = GEAR[r[0]], t = el('div'); d.append(ic(r[0])); t.append(el('b', '', (G ? `${G.n} ${g.me.gear[r[0]] + 1}` : ITEMS[r[0]].n) + (r[1] > 1 ? ` ×${r[1]}` : '')), el('p', '', r[4])); const c = el('div', 'cost'), k = this.cost(r); for (const q in k) { const s = el('span', g.count(q) < k[q] ? 'no' : ''); s.append(ic(q), `${Math.min(g.count(q), 999)}/${k[q]}`); s.title = ITEMS[q].n; c.append(s); } t.append(c); const b = el('button', lock ? 'need' : '', lock ? 'Needs ' + STATION[r[3]] : 'Make'); b.disabled = !ok; b.onclick = () => { g.craft(r); this.bag(); }; d.append(t, b); return d; })); $('pcraft').scrollTop = keep;
  }
  inv() {
    const g = this.g, I = $('inv'), B = $('box'); B.hidden = $('boxh').hidden = !this.box; if (this.box) B.replaceChildren(...Array.from({ length: 21 }, (_, i) => { const s = this.box.s?.[i]; const b = slotEl(s ? { id: s[0], n: s[1] } : null); b.onclick = () => { g.fromBox(this.box, i); this.inv(); this.bar(); }; return b; })); I.replaceChildren(...g.me.inv.map((s, i) => { const b = slotEl(s); if (i === this.pick) b.classList.add('pick'); b.onclick = () => { if (this.box) { if (s) g.toBox(this.box, i); this.inv(); this.bar(); return; } if (this.pick < 0) { if (s) this.pick = i; } else if (this.pick === i) this.pick = -1; else { g.swap(this.pick, i); this.pick = -1; } g.sfx('tap'); this.inv(); this.bar(); }; return b; }));
    const s = g.me.inv[this.pick], n = $('info'); n.replaceChildren(); if (s) { const q = ITEMS[s.id]; n.append(el('b', '', q.n), { drill: `Digs at ${q.pow}× speed`, blade: `${q.dmg} damage, close up`, gun: `${q.dmg} damage from a distance`, tile: 'Building block', wall: 'Goes behind you', obj: 'Place it anywhere it fits', use: s.id === 'kit' ? 'Use it to restore 50 hull' : 'Use it to call the Wurm', mat: 'For crafting' }[q.kind] + '. Tap another slot to move it.'); } else if (this.box) n.append('Tap an item to store it. Tap one in the locker to take it back.'); else n.append('Tap an item, then a slot, to move it. The top row is your quick bar.');
    $('gear').replaceChildren(...Object.keys(GEAR).map(k => { const d = el('div'), t = el('span'); t.append(el('b', '', GEAR[k].n), `Level ${g.me.gear[k]} of ${GEAR[k].max}`); d.append(ic(k), t); return d; }));
  }
  // ---- messages
  toast(t, ms = 2600) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), ms); }
  float(t, x, y, c = '#fff', size = 16) { if (this.fl.length > 16) this.fl.shift().e.remove(); const e = el('div', 'fl', t); e.style.color = c; e.style.fontSize = size + 'px'; $('floats').append(e); const same = this.fl.filter(f => f.t > .75 && Math.abs(f.x - x) < 1.5).length; this.fl.push({ e, x, y: y + same * .42, t: 1 }); }
  floats(dt, v) { for (let i = this.fl.length - 1; i >= 0; i--) { const f = this.fl[i]; f.t -= dt / 1.1; if (f.t <= 0) { f.e.remove(); this.fl.splice(i, 1); continue; } f.y += dt * 1.1 * f.t; const [a, b] = v.toScreen(f.x, f.y); f.e.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px) translate(-50%,-50%)`; f.e.style.opacity = Math.min(1, f.t * 2.5); } }
  goal() { const g = this.g, G = GOALS[g.me.goal]; $('goal').hidden = !G; if (!G || $('goal').classList.contains('done')) return; const n = Math.min(G.n, G.f(g)); $('goalt').textContent = G.n > 1 ? `${G.t} (${Math.floor(n)}/${G.n})`.replace('(', '').replace(')', '') : G.t; $('goalb').style.width = n / G.n * 100 + '%'; $('goalb').parentElement.hidden = G.n <= 1; }
  // ---- dialogs
  dialog(parts) { const c = $('card'); c.replaceChildren(...parts.filter(Boolean)); $('dlg').hidden = false; }
  shut() { $('dlg').hidden = true; }
  h(t) { return el('h2', '', t); } p(t) { return el('p', '', t); }
  b(t, f, go) { const b = el('button', 'big' + (go ? ' go' : ''), t); b.onclick = () => { this.g.sfx('tap'); f(b); }; return b; }
  code(c) { const d = el('div'); d.id = 'code'; d.setAttribute('aria-label', 'Code ' + c); d.append(...[...c].map(x => el('span', '', x))); return d; }
  el = el;
}
