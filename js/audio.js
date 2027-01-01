// All sound is made in the browser. Soft plucks and pads follow where you are.
let ac, out, mus, noise, dly, muted = false, musicOn = true, mode = 'day', nextT = 0, beat = 0, hum, humG, humF, last = {};
const hz = s => 261.63 * 2 ** (s / 12), SC = { day: [0, 2, 4, 7, 9], green: [0, 4, 5, 7, 11], night: [0, 3, 5, 7, 10], cave: [0, 2, 3, 7, 8], deep: [0, 1, 5, 7, 8], boss: [0, 3, 6, 7, 10] }, KEY = { day: 0, green: 2, night: -3, cave: -5, deep: -8, boss: -7 }, CH = [[0, 2, 4], [3, 0, 2], [1, 3, 0], [4, 1, 3]];
export const setMuted = v => { muted = v; if (out) out.gain.setTargetAtTime(v ? 0 : .5, ac.currentTime, .02); };
export const setMusic = v => { musicOn = v; if (mus) mus.gain.setTargetAtTime(v ? .5 : 0, ac.currentTime, .3); };
export const setMode = m => { mode = m; };
export function wake() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); const lim = ac.createDynamicsCompressor(); lim.connect(ac.destination); out = ac.createGain(); out.gain.value = muted ? 0 : .5; out.connect(lim); mus = ac.createGain(); mus.gain.value = musicOn ? .5 : 0; mus.connect(lim);
      dly = ac.createDelay(1); dly.delayTime.value = .42; const fb = ac.createGain(); fb.gain.value = .42; const lp = ac.createBiquadFilter(); lp.frequency.value = 2200; dly.connect(lp).connect(fb).connect(dly); lp.connect(mus);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .08 * (Math.random() * 2 - 1)) / 1.08; d[i] = l * 4; }
      hum = ac.createBufferSource(); hum.buffer = noise; hum.loop = true; humF = ac.createBiquadFilter(); humF.type = 'bandpass'; humF.Q.value = 2.5; humF.frequency.value = 500; humG = ac.createGain(); humG.gain.value = 0; hum.connect(humF).connect(humG).connect(out); hum.start();
      setInterval(compose, 90); document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume());
    } if (ac.state === 'suspended') ac.resume();
  } catch { ac = null; }
}
function voice(f, t, len, vol, type, to, dst, at = .008) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.0006, t + len); o.connect(g); g.connect(dst); o.start(t); o.stop(t + len + .03); return g; }
function compose() {
  if (ac.state !== 'running' || !musicOn) { nextT = ac.currentTime + .1; return; } if (nextT < ac.currentTime) nextT = ac.currentTime + .05;
  while (nextT < ac.currentTime + .3) { const b = beat++, s = SC[mode], k = KEY[mode], ch = CH[(b >> 4) % 4], step = mode === 'boss' ? .16 : mode === 'cave' || mode === 'deep' ? .34 : .27, n = (i, o) => hz(k + s[((i % 5) + 5) % 5] + 12 * (o + Math.floor(i / 5)));
    if (b % 16 === 0) for (const [j, i] of ch.entries()) voice(n(i, -1), nextT, step * 17, .05, j ? 'sine' : 'triangle', 0, mus, step * 4);
    if (mode === 'boss') { if (b % 2 === 0) voice(n(ch[0], -2), nextT, .2, .16, 'sawtooth', 0, mus); if (b % 4 === 0) voice(110, nextT, .18, .4, 'sine', 42, mus); } else if (b % 8 === 0) voice(n(ch[0], -2), nextT, step * 6, .12, 'sine', 0, mus);
    const p = mode === 'boss' ? .5 : mode === 'deep' ? .16 : mode === 'cave' ? .25 : mode === 'night' ? .3 : .44; if (Math.random() < (b % 2 ? p * .5 : p)) { const g = voice(n(ch[Math.floor(Math.random() * 3)] + (Math.random() < .3 ? 1 : 0), Math.random() < .4 ? 1 : 0), nextT, .9, .085, mode === 'green' || mode === 'day' ? 'triangle' : 'sine', 0, mus); g.connect(dly); }
    nextT += step; }
}
const puff = (t, len, vol, f0, f1, q = 1) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len); };
export function drillHum(v, p = 1) { if (!ac) return; humG.gain.setTargetAtTime(v * .55, ac.currentTime, .04); humF.frequency.setTargetAtTime(360 + 420 * p, ac.currentTime, .08); }
export function sfx(k, a = 0) {
  if (!ac || muted || ac.state !== 'running') return; const t = ac.currentTime; if (last[k] && t - last[k] < .035) return; last[k] = t; const v = (f, d, l, g, ty = 'sine', to) => voice(f, t + d, l, g, ty, to, out);
  if (k === 'break') { puff(t, .13, 1.1, 1500 - a * 500, 260); v(170 - a * 50, 0, .1, .2, 'triangle', 80); } else if (k === 'ore') { puff(t, .1, .7, 2400, 800); v(hz(12 + a * 2), 0, .3, .2); v(hz(19 + a * 2), .05, .35, .16); } else if (k === 'place') { v(240, 0, .08, .25, 'triangle', 150); puff(t, .05, .6, 900, 400); }
  else if (k === 'no') { v(190, 0, .1, .16, 'triangle', 150); v(150, .08, .14, .16, 'triangle', 115); } else if (k === 'jump') v(260, 0, .13, .13, 'sine', 480); else if (k === 'land') puff(t, .09, .5, 320, 120); else if (k === 'jet') puff(t, .14, .34, 700, 1300);
  else if (k === 'swing') puff(t, .13, .55, 900, 2600, 2); else if (k === 'hit') { v(320, 0, .1, .25, 'square', 120); puff(t, .08, .8, 1800, 500); } else if (k === 'shot') v(1100, 0, .14, .13, 'square', 260); else if (k === 'hurt') { v(220, 0, .22, .3, 'sawtooth', 70); puff(t, .15, .8, 800, 200); } else if (k === 'pop') { v(300, 0, .12, .25, 'sine', 900); v(hz(12), .06, .2, .15); }
  else if (k === 'craft') [0, 4, 7, 12].forEach((s, i) => v(hz(s + 7), i * .055, .3, .18, 'triangle')); else if (k === 'bloom') [0, 4, 7, 11, 14, 16, 19].forEach((s, i) => v(hz(s), i * .09, 1.1, .15, i % 2 ? 'triangle' : 'sine')); else if (k === 'chest') [0, 7, 12, 16, 19].forEach((s, i) => v(hz(s), i * .07, .5, .17)); else if (k === 'goal') [0, 7, 12, 16].forEach((s, i) => v(hz(s + 5), i * .08, .6, .17, 'triangle'));
  else if (k === 'down') { v(420, 0, .8, .25, 'triangle', 46); puff(t, .5, .8, 1500, 150); } else if (k === 'roar') { v(90, 0, 1.3, .5, 'sawtooth', 38); puff(t, 1.2, 1.4, 200, 90); } else if (k === 'door') { v(150, 0, .2, .09, 'sawtooth', a ? 230 : 110); puff(t, .22, .5, 500, 1100, 3); v(a ? 420 : 180, .2, .07, .2, 'triangle', a ? 300 : 90); } else if (k === 'tap') v(620, 0, .06, .1, 'triangle'); else if (k === 'join') { v(hz(7), 0, .2, .2); v(hz(14), .1, .35, .2); }
}
