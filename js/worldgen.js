// Builds a planet from a seed. Returns flat arrays plus a list of objects.
import { W, H, SEA, A, B, TILES, WALLS, natural, ground } from './data.js';
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function noise(seed) {
  const h = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647 ^ 91138233) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; };
  return { h, n2, f2: (x, y) => n2(x, y) * .62 + n2(x * 2.03 + 9, y * 2.03 - 4) * .28 + n2(x * 4.1 - 7, y * 4.1 + 3) * .12 };
}
export function generate(seed) {
  const R = rng(seed), N = noise(seed & 0xffff), tile = new Uint8Array(W * H), wall = new Uint8Array(W * H), water = new Uint8Array(W * H), objs = [], top = new Int16Array(W), mid = W >> 1;
  const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? A.CORE : tile[y * W + x], put = (x, y, t) => { if (x > 1 && y > 2 && x < W - 2 && y < H) tile[y * W + x] = t; };
  const int = (a, b) => a + Math.floor(R() * (b - a + 1));
  // ---- the surface: rolling dunes, mesas and icy craters
  for (let x = 0; x < W; x++) {
    let s = SEA + N.n2(x / 62, 1.5) * 13 + N.n2(x / 24, 7.5) * 6 + N.n2(x / 8, 3.5) * 1.6;
    const m = N.n2(x / 40, 20.5); if (m > .3) s += Math.min((m - .3) * 60, 9) * (m > .42 ? 1 : .6);
    const d = Math.abs(x - mid); if (d < 16) { const k = Math.max(0, (d - 7) / 9); s = SEA + 1 + (s - SEA - 1) * k * k * (3 - 2 * k); }
    top[x] = Math.round(s);
  }
  const craters = []; for (let i = 0, x = int(20, 40); x < W - 26; i++, x += int(44, 78)) { if (Math.abs(x - mid) < 24) { x = mid + 25; } const r = int(6, 11), dep = int(3, 6); let lip = 0; for (let k = -r; k <= r; k++) lip += top[x + k]; lip = Math.round(lip / (2 * r + 1)); craters.push([x, r]); for (let k = -r - 2; k <= r + 2; k++) { const q = Math.abs(k) / r; if (q <= 1) top[x + k] = Math.round(lip - dep * (1 - q * q)); else top[x + k] = Math.max(top[x + k], lip + 1); } craters[craters.length - 1].push(lip - Math.ceil(dep * .35)); }
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    const s = top[x], d = s - y, i = y * W + x; if (d < 0) continue;
    const soft = 7 + N.n2(x / 17, 40.5) * 5, patch = N.f2(x / 11, y / 9), deepY = 74 + N.f2(x / 30, y / 30) * 12;
    tile[i] = y < deepY ? (patch > .5 ? A.ROCK : A.DEEP) : d < soft ? (patch > .46 && d > 2 ? A.ROCK : A.DUST) : (patch < -.34 ? A.DUST : A.ROCK);
    if (d > 0) wall[i] = y < deepY + 3 ? B.DEEP : d < soft + 3 ? B.DUST : B.ROCK;
    // winding tunnels that widen with depth, plus big caverns further down
    const e = Math.min(1, Math.max(0, (d - 5) / 34)), t1 = Math.abs(N.f2(x / 27 + 50, y / 15)), t2 = Math.abs(N.f2(x / 19 - 80, y / 24 + 30)), cav = N.f2(x / 30 + 120, y / 17 - 60);
    if (d > 4 && (t1 < .035 + .05 * e || (t2 < .03 * e + .012 && d > 14) || cav > .62 - .20 * e)) tile[i] = A.AIR;
  }
  for (let x = 0; x < W; x++) { const b = N.n2(x / 9, 60.5), n = b > .28 ? 2 : b > -.1 ? 1 : 0; for (let k = 0; k <= n; k++) if (Math.abs(x - mid) > 9 || k === 0) wall[(top[x] + k) * W + x] = B.DUST; } // a second row of dunes behind
  for (const [x, r, lvl] of craters) for (let k = -r; k <= r; k++) for (let y = top[x + k] + 1; y <= lvl; y++) { tile[y * W + x + k] = A.ICE; }
  // ---- ways down from the surface
  for (let n = 0; n < 15; n++) { let x = n === 0 ? mid + 19 : n === 1 ? mid - 22 : int(12, W - 12), y = top[x] + 1, a = -1.57 + (R() - .5), len = int(26, 64); for (let k = 0; k < len; k++) { const r = 1.15 + R() * .7; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j < r * r + .3) { const X = Math.round(x + i), Y = Math.round(y + j); if (at(X, Y) !== A.ICE) put(X, Y, A.AIR); } x += Math.cos(a) * 1.1; y += Math.sin(a) * .95; a += (R() - .5) * .9; if (a > -.25) a = -.45; if (a < -2.9) a = -2.7; } }
  // ---- ore: blobs inside a depth range
  const blob = (t, count, lo, hi, size, skip) => { for (let n = 0; n < count; n++) { let x = int(4, W - 5), y = int(lo, hi); if (y > top[x] - 2) y = top[x] - int(3, 9); const s = int(size[0], size[1]); for (let k = 0; k < s; k++) { const c = at(x, y); if (c && c !== A.ICE && c !== A.CORE && (!skip || c !== skip)) put(x, y, t); const q = R(); if (q < .3) x++; else if (q < .6) x--; else if (q < .8) y++; else y--; } } };
  blob(A.COPPER, 250, 84, 152, [4, 9]); blob(A.IRON, 190, 40, 126, [4, 9]); blob(A.GOLD, 105, 24, 108, [3, 7]); blob(A.COBALT, 135, 8, 74, [4, 9]); blob(A.PRISM, 70, 5, 48, [3, 7]); blob(A.ICE, 60, 50, 128, [12, 34]);
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { let x = mid + s * (6 + k * 5), y = top[x] - 4 - (k % 3) * 2; for (let q = 0; q < 4; q++) { if (at(x, y)) put(x, y, A.COPPER); x += q % 2; y -= (q + 1) % 2; } } // copper is never far from the lander
  // ---- old rooms left by whoever was here first
  const solidRoom = []; for (let n = 0; n < 26; n++) { const w = int(8, 13), h = int(5, 6), x = int(8, W - 24), y = int(10, 118); if (solidRoom.some(r => Math.abs(r[0] - x) < 18 && Math.abs(r[1] - y) < 12)) continue; solidRoom.push([x, y]); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const e = i === 0 || j === 0 || i === w - 1 || j === h - 1, gone = R() < .16; if (e) { if (!gone) put(x + i, y + j, A.RUIN); else put(x + i, y + j, A.AIR); } else { put(x + i, y + j, A.AIR); } wall[(y + j) * W + x + i] = R() < .9 ? B.RUIN : wall[(y + j) * W + x + i]; } for (const q of [2, w - 3]) { put(x + q, y, A.RUIN); } objs.push(['chest', x + (w >> 1), y + 1]); put(x + (w >> 1), y, A.RUIN); objs.push(['glow', x + 2, y + 3], ['glow', x + w - 3, y + 3]); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (y < 3 || x < 2 || x > W - 3) { if (y < 3 || y < top[x]) { tile[y * W + x] = A.CORE; } }
  // ---- pools settle in cave bottoms
  for (let n = 0; n < 420; n++) { const x = int(6, W - 7), y0 = int(8, 128); let y = y0; if (at(x, y)) continue; while (y > 3 && !at(x, y - 1)) y--; if (y0 - y > 20 || wall[y * W + x] === B.RUIN) continue; const lvl = y + int(1, 2), seen = new Set(), q = [[x, y]]; let ok = true; while (q.length) { const [a, b] = q.pop(), k = b * W + a; if (seen.has(k) || b > lvl || at(a, b)) continue; seen.add(k); if (seen.size > 90 || b < y - 3) { ok = false; break; } q.push([a + 1, b], [a - 1, b], [a, b - 1], [a, b + 1]); } if (ok) for (const k of seen) water[k] = 8; }
  // ---- things growing on cave floors
  const taken = new Set(objs.map(o => o[2] * W + o[1]));
  for (let x = 4; x < W - 4; x++) for (let y = 5; y < top[x] - 3; y++) {
    const i = y * W + x; if (tile[i] || !at(x, y - 1) || at(x, y - 1) === A.RUIN || water[i] || taken.has(i) || wall[i] === B.RUIN) continue;
    const r = R(), grove = N.n2(x / 26, y / 20 + 300), cry = N.n2(x / 22 + 90, y / 18 + 500); let k = null;
    if (y < 78 && cry > .25 ? r < .5 : y < 60 && r < .03) k = 'shard'; else if (y < 138 && grove > .22 ? r < .48 : r < .035) k = 'cap'; else if (r > .955) k = 'pod'; else if (r > .942 && y < 130) k = 'chest';
    if (k) { objs.push([k, x, y]); taken.add(i); }
  }
  for (const s of [-13, 12]) { const x = mid + s; objs.push(['pod', x, top[x] + 1]); } // the first beacon is free if you look around
  for (let x = mid - 4; x < mid + 6; x++) { for (let y = top[x] - 2; y <= SEA + 1; y++) if (!at(x, y)) put(x, y, A.DUST); for (let y = SEA + 2; y < SEA + 8; y++) tile[y * W + x] = A.AIR; }
  objs.push(['lander', mid - 1, SEA + 2]);
  return enrich({ tile, wall, water, objs, top, spawn: [mid + 4.5, SEA + 2.2] }, seed);
}
// Trees, bushes, scrap, clay, sand and coal. Leaves room around anything a player has built.
export function enrich(g, seed) {
  const { tile, wall, water, objs, top } = g, R = rng(seed ^ 0x5bd1e995), N = noise(seed + 77 & 0xffff), mid = W >> 1, int = (a, b) => a + Math.floor(R() * (b - a + 1)), keep = new Uint8Array(W * H), taken = new Set();
  const guard = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < W && b < H) keep[b * W + a] = 1; } };
  for (let i = 0; i < tile.length; i++) if ((tile[i] && TILES[tile[i]].built && tile[i] !== A.RUIN) || (wall[i] && WALLS[wall[i]].built && wall[i] !== B.RUIN)) guard(i % W, (i / W) | 0, 3);
  for (const [k, x, y] of objs) { for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) taken.add((y + b) * W + x + a); if (k === 'lander') { for (let a = -1; a < 7; a++) for (let b = 0; b < 4; b++) taken.add((y + b) * W + x + a); } else if (!/cap|shard|pod|chest|flower|glow/.test(k)) guard(x, y, 3); }
  const blob = (t, count, lo, hi, size, on) => { for (let n = 0; n < count; n++) { let x = int(4, W - 5), y = int(lo, hi); if (y > top[x] - 1) y = top[x] - int(1, 10); const s = int(size[0], size[1]); for (let k = 0; k < s; k++) { if (x > 2 && x < W - 3 && y > 4 && y < H) { const i = y * W + x; if (!keep[i] && on.includes(tile[i])) tile[i] = t; } const q = R(); if (q < .32) x++; else if (q < .64) x--; else if (q < .82) y++; else y--; } } };
  for (let x = 3; x < W - 3; x++) { if (N.n2(x / 34, 9.5) < .34 || Math.abs(x - mid) < 20) continue; for (let y = top[x] - 5 - Math.round(N.n2(x / 7, 3.5) * 2); y <= top[x]; y++) { const i = y * W + x; if (!keep[i] && tile[i] === A.DUST) tile[i] = A.SAND; } } // dune fields
  blob(A.CLAY, 95, 108, 152, [10, 26], [A.DUST, A.ROCK]); blob(A.SAND, 40, 90, 148, [10, 24], [A.DUST, A.ROCK]); blob(A.COAL, 210, 52, 151, [4, 10], [A.DUST, A.ROCK]);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { let x = mid + s * (8 + k * 6), y = top[x] - 5 - k; for (let q = 0; q < 4; q++) { const i = y * W + x; if (!keep[i] && (tile[i] === A.DUST || tile[i] === A.ROCK)) tile[i] = k % 2 ? A.CLAY : A.COAL; x += (q + 1) % 2; y -= q % 2; } }
  // ---- what grows and lies on the surface
  let gap = 0; for (let x = 4; x < W - 4; x++) {
    let y = Math.min(H - 8, top[x] + 7); while (y > top[x] - 9 && !tile[y * W + x]) y--; const t = tile[y * W + x], i = (y + 1) * W + x; gap--; if (!ground(t) || water[i] || keep[i] || taken.has(i) || tile[i]) continue; const r = R(), d = Math.abs(x - mid), wood = N.n2(x / 21, 31.5);
    const room = h => { for (let b = 1; b <= h; b++) if (tile[(y + b) * W + x] || taken.has((y + b) * W + x)) return false; return true; }; let k = null, v = 0;
    if (gap <= 0 && room(5) && d > 5 && t !== A.SAND && r < (wood > -.05 || d < 34 ? .74 : .2)) { k = t === A.SOIL ? 'tree' : 'rtree'; v = int(0, 3); gap = int(3, 6); } else if (t === A.SAND && gap <= 0 && r < .22 && room(2)) { k = 'cactus'; gap = 4; } else if (gap !== 2 && r > .86 && d > 4) k = R() < .62 ? 'bush' : 'scrap';
    if (k) { objs.push(v ? [k, x, y + 1, v] : [k, x, y + 1]); taken.add(i); }
  }
  for (let n = 0; n < 1500; n++) { const x = int(5, W - 6), y = int(8, 140), i = y * W + x; if (tile[i] || !natural(tile[i - W]) || water[i] || taken.has(i) || keep[i] || !wall[i] || WALLS[wall[i]].built) continue; objs.push([R() < .7 ? 'scrap' : 'bush', x, y]); taken.add(i); if (n > 1100) break; }
  return g;
}
