// Camera, sky, water, props, particles and the final image.
import * as THREE from './three.js';
import { W, H, SEA, A, B, TILES, OBJ } from './data.js';
import { Light, LW, LH } from './world.js';
import { U, LIGHT, patch, makeTextures } from './shade.js';
import { Ground, ZM } from './terrain.js';
import { PROPS, MACHINES, Kit, M, rbox, sph, envScene, itemModel } from './models.js';
const C = THREE.Color, V = THREE.Vector3, mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const FULL = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const lin = c => new C(c);
const SKY = { // barren and living skies for day, dusk and night: [low, high, far ridge, near ridge, light]
  dry: { day: ['#ffc08a', '#d9785a', '#d98a68', '#a8523c', '#fff0d8'], dusk: ['#ff9a5c', '#7a3a68', '#9c4a5a', '#5c2a44', '#ffb27a'], night: ['#4a2a58', '#120c2c', '#3a2448', '#1e1230', '#8fa0ff'] },
  wet: { day: ['#d9f6ff', '#4aa6ee', '#8fc6b8', '#4a9a5c', '#fff6e0'], dusk: ['#ffc49a', '#5a64b8', '#7a7fa0', '#35586a', '#ffc08a'], night: ['#27457c', '#080f30', '#20365c', '#0f2238', '#a8c0ff'] },
};
for (const a in SKY) for (const b in SKY[a]) SKY[a][b] = SKY[a][b].map(lin);

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false }); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.autoClear = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 1, .5, 200); this.pos = new THREE.Vector2(W / 2, SEA); this.shake = 0; this.zoom = 1;
    makeTextures(); const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(envScene(), .03).texture; this.scene.environment = env; this.env = env;
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -.0012; this.sun.shadow.normalBias = .035; this.scene.add(this.sun, this.sun.target);
    this.light = new Light(); this.lm = new THREE.DataTexture(this.light.out, LW, LH); this.lm.minFilter = this.lm.magFilter = THREE.LinearFilter; U.uLM.value = this.lm;
    this.ground = new Ground(this.scene); this.pools = {}; this.machines = new Map(); this.life = 0; this.near = 0; this.q = 1; this.fps = 60;
    this.makeSky(); this.makeWater(); this.makePost(); this.makeFx();
  }
  attach(w) { this.w = w; this.ground.attach(w); for (const m of this.machines.values()) this.scene.remove(m.g); this.machines.clear(); this.stale = true; this.life = w.life(); this.near = w.lifeNear(w.spawn[0]); this.pos.set(w.spawn[0], w.spawn[1] + 1); w.onObj = () => { this.stale = true; }; }
  // ---- size and quality
  size(w, h, dpr) { this.vw = w; this.vh = h; this.dpr = dpr; this.r.setPixelRatio(1); const a = this.pw = Math.max(2, Math.round(w * dpr)), b = this.ph = Math.max(2, Math.round(h * dpr)); this.r.setSize(a, b, false); this.cam.aspect = w / h; const port = w < h; this.tall = port ? 11.6 / this.cam.aspect : Math.max(13.2, Math.min(15.5, 27 / this.cam.aspect)); this.cam.fov = port ? 34 : 38; this.cam.updateProjectionMatrix(); this.main.setSize(a, b); let x = a, y = b; for (const t of this.mips) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); t.setSize(x, y); t.userData = [1 / x, 1 / y]; } this.up.forEach((t, i) => { const s = this.mips[i]; t.setSize(s.width, s.height); }); this.stale = true; this.offs = port ? .07 : 0; }
  quality(q) { this.q = q; this.main.dispose(); this.main.samples = q > 1 ? 4 : q > 0 ? 2 : 0; this.sun.castShadow = q > 0; U.uRefl.value = 1; }
  // ---- sky: gradient, sun, ringed neighbour, stars, clouds and far mesas
  makeSky() {
    this.sk = { lo: { value: new C() }, hi: { value: new C() }, far: { value: new C() }, near: { value: new C() }, uS: { value: new THREE.Vector4(0, 0, 1, 0) }, uP: { value: new THREE.Vector4() }, uLf: { value: 0 }, uNt: { value: 0 }, uTime: U.uTime, sc: { value: new C() } };
    const m = new THREE.ShaderMaterial({ uniforms: this.sk, depthWrite: false, depthTest: false, vertexShader: FULL, fragmentShader: `
      varying vec2 vU; uniform vec3 lo,hi,far,near,sc; uniform vec4 uS,uP; uniform float uLf,uNt,uTime;
      float h21(vec2 p){ p=fract(p*vec2(127.31,311.77)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
      float vn(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h21(vec2(i,1.)),h21(vec2(i+1.,1.)),f); }
      float mesa(float x,float s){ float a=vn(x+s)*.6+vn(x*2.3+s*3.)*.3; float t=smoothstep(.45,.52,a)*.28+smoothstep(.62,.67,a)*.22; return mix(a*.55+t,a*.9+.1*vn(x*7.+s),uLf*.75); }
      float trees(float x,float s){ float i=floor(x*16.+s),f=fract(x*16.+s)-.5; float h=h21(vec2(i,s)); return step(.3,h)*max(0.,sqrt(max(0.,.25-f*f)))*.10*(.6+.7*h)*uLf; }
      float cl(vec2 p,vec2 c,float s){ p=(p-c)/s; float d=min(min(length(p)-.42,length(p-vec2(.5,-.1))-.3),length(p+vec2(.52,.12))-.28); vec2 b=abs(p-vec2(0.,-.26))-vec2(.62,.0); d=min(d,length(max(b,0.))+min(max(b.x,b.y),0.)-.15); return d*s; }
      void main(){ vec2 p=(vU*2.-1.)*uP.xy; float y=p.y-uP.w; vec3 c=mix(lo,hi,smoothstep(-.1,1.25,y)); float px=.004;
        vec2 g=p*9.+uP.z*.1, n=floor(g), f=fract(g)-.5; float h=h21(n+.3); vec2 o=(vec2(h21(n+1.9),h21(n+8.3))-.5)*.7; float s=(.03+.05*h21(n+5.))*step(.6,h); c+=uNt*vec3(1.,.95,.85)*(1.-smoothstep(s*.3,s,length(f-o)))*step(.001,s)*(.6+.4*sin(uTime*2.*h+h*40.))*smoothstep(.1,.5,y)*1.5;
        { vec2 q=p-vec2(uP.x*.42,.62); q=mat2(.93,-.36,.36,.93)*q; float R=.24,d=length(q); vec3 pc=mix(vec3(1.,.72,.55),vec3(.80,.52,.72),.5+.5*sin(q.y*38.+sin(q.x*8.)*.6)); float lit=smoothstep(-.9,.9,dot(q/R,normalize(uS.xy-vec2(uP.x*.42,.62)+1e-4))*1.2); vec3 hz=mix(c,pc*(.25+.85*lit),.42+.4*uNt); c=mix(c,hz,1.-smoothstep(R-px,R+px,d)); float e=length(q*vec2(1.,4.6)); float k=smoothstep(R*1.3,R*1.3+.01,e)*(1.-smoothstep(R*1.9,R*1.9+.01,e))*(1.-.6*smoothstep(.0,.012,.012-abs(e-R*1.58))); k*=max(step(R,d),step(q.y,0.)); c=mix(c,mix(c,vec3(1.,.84,.70),.5+.3*uNt),k); }
        float sd=length(p-uS.xy); c+=sc*(exp(-sd*3.2)*.38+exp(-sd*14.)*.5)*uS.z; c=mix(c,sc*3.2,(1.-smoothstep(.075,.082,sd))*uS.z); { vec2 q=p-uS.xy*vec2(-1.,1.); float d=length(q); c=mix(c,vec3(.95,.95,1.)*(1.-.2*step(length(q-vec2(.02,.015)),.02)),(1.-smoothstep(.055,.06,d))*uNt*(1.-uS.z)); }
        vec3 cc=mix(vec3(1.),lo,.35)*mix(1.,.22,uNt); float k=uTime*.006+uP.z*.010, W=uP.x*2.+1.6; for(int i=0;i<5;i++){ float q=float(i), x=mod(q*1.13+k*(1.+.3*q),W)-W*.5; float d=cl(p,vec2(x,.42+.5*h21(vec2(q,2.))+uP.w),.16+.09*h21(vec2(q,4.))); c=mix(c,cc,(1.-smoothstep(0.,px*2.,d))*mix(.28,.92,uLf)); }
        float x=p.x; float r1=mesa((x+uP.z*.018)*1.6,3.)*.30+.10+trees(x+uP.z*.018,1.)*.5; c=mix(c,mix(far,lo,.45),1.-smoothstep(0.,px,y-r1)); c=mix(c,lo,.35*smoothstep(.25,-.1,y));
        float r2=mesa((x+uP.z*.034)*1.25,17.)*.30+.0+trees(x+uP.z*.034,5.); c=mix(c,mix(far,near,.45),1.-smoothstep(0.,px,y-r2)); float r3=mesa((x+uP.z*.058)*.95,41.)*.26-.10+trees(x+uP.z*.058,9.)*1.5; c=mix(c,near,1.-smoothstep(0.,px,y-r3)); c=mix(c,mix(near,lo,.35),.45*smoothstep(.0,-.5,y));
        gl_FragColor=vec4(c,1.); }` });
    const q = this.skyMesh = new THREE.Mesh(tri, m); q.frustumCulled = false; q.renderOrder = -10; this.scene.add(q);
  }
  setSky(t, dt) {
    const a = t * Math.PI * 2, el = Math.sin(a), day = ss(-.10, .28, el), dusk = ss(.42, .0, Math.abs(el - .06)), k = ss(.12, .8, this.near * .68 + ss(0, 60, this.life) * .32), s = this.sk; this.day = day; this.k = k;
    const pick = (i, out) => { const A = SKY.dry, B = SKY.wet, f = z => { const c = z.night[i].clone().lerp(z.day[i], day); return c.lerp(z.dusk[i], dusk * .85); }; out.copy(f(A)).lerp(f(B), k); return out; };
    pick(0, s.lo.value); pick(1, s.hi.value); pick(2, s.far.value); pick(3, s.near.value); pick(4, s.sc.value); s.uLf.value = k; s.uNt.value = 1 - day; U.uLife.value = k;
    const tn = Math.tan(this.cam.fov * Math.PI / 360) * 3.3; s.uP.value.set(tn * this.cam.aspect, tn, this.cam.position.x, -(this.pos.y - SEA - 1) * .045 - .30 + this.offs * 2);
    s.uS.value.set(-Math.cos(a) * tn * this.cam.aspect * .8, el * .85 + .02 + s.uP.value.w * .3, ss(-.14, .02, el), 0);
    const L = U.uSunD.value.set(-Math.cos(a) * .75, .5 + Math.abs(el) * .55, .78).normalize(); this.sun.position.set(this.pos.x, this.pos.y, 0).addScaledVector(L, 40); this.sun.target.position.set(this.pos.x, this.pos.y, -.6); this.sun.color.copy(s.sc.value); this.sun.intensity = mix(.55, 3.5, day); this.skyVis = this.sun.intensity; U.uSunC.value.copy(s.sc.value).multiplyScalar(this.sun.intensity);
    U.uAmb.value.copy(s.hi.value).lerp(s.lo.value, .5).lerp(new C(1, 1, 1), .35).multiplyScalar(mix(.30, 1.02, day));
    const c = this.sun.shadow.camera, hh = this.tall * .62, ww = hh * Math.max(1, this.cam.aspect) * 1.1; if (c.right !== ww) { c.left = -ww; c.right = ww; c.top = hh + 3; c.bottom = -hh - 3; c.near = 10; c.far = 75; c.updateProjectionMatrix(); }
  }
  // ---- water: a mirror seen from the side
  makeWater() {
    this.wm = new THREE.ShaderMaterial({ uniforms: { ...U, uDay: { value: 1 }, uTint: { value: lin('#1c8fc4') } }, transparent: true, depthWrite: false, side: 2, vertexShader: `attribute float aY; varying vec3 vW; varying float vY; uniform float uTime; void main(){ vec3 p=position; float w=(sin(p.x*1.9+uTime*1.5)+sin(p.x*3.7-uTime*2.1))*.022; float s=1.-smoothstep(.0,.3,aY-p.y); p.y+=w*s; vY=aY+w-p.y; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec3 vW; varying float vY; ${LIGHT} uniform vec3 uTint,uSunC,uSunD; 
      void main(){ vec2 g; vec4 L=lightAt(vW.xy+vec2(0.,.3),g); float top=step(vW.z,-.09); vec3 li=uSunC*.22*L.a+uAmb*L.a*.8+L.rgb*1.5+uFloor*2.; vec2 rp=vec2(sin(vW.x*7.+uTime*1.9+vW.z*5.)+sin(vW.x*13.-uTime*2.7+vW.z*9.),sin(vW.z*16.+uTime*2.3+vW.x*3.))*.5; vec3 c; float a;
        if(top>.5){ vec3 n=normalize(vec3(rp.x*.10,1.,rp.y*.12)),v=normalize(vW-cameraPosition),R=reflect(v,n); float F=.35+.65*pow(1.-max(dot(-v,n),0.),3.); vec3 m=mirror(vW,R,li*.5,1.); c=mix(uTint*li*.55,m,F); c+=uSunC*L.a*pow(max(dot(R,uSunD),0.),90.)*1.4; a=.93; }
        else { float d=max(vY,0.); vec2 q=vec2(vW.x+rp.x*.035*(1.+d),vW.y+2.*d+.05+rp.y*.02); vec4 k=uPVP*vec4(q,-.6,1.); vec2 uv=k.xy/k.w*.5+.5; vec2 e=smoothstep(vec2(0.),vec2(.06),uv)*smoothstep(vec2(0.),vec2(.06),1.-uv); vec3 m=min(texture2D(uPrev,uv).rgb,vec3(4.)); float w=exp(-d*.75)*.62*e.x*e.y;
          float ca=pow(.5+.5*sin(vW.x*5.+sin(vW.y*4.+uTime)*1.3+uTime*.8),6.)*exp(-d*.8); c=uTint*li*(.55+.45*exp(-d*.5))+ca*li*.12; c=mix(c,m*vec3(.72,.92,1.),w); c+=li*.9*(1.-smoothstep(.015,.05,abs(vY-.03))); a=mix(.56,.84,1.-exp(-d*.5)); a=max(a,w*1.2); }
        gl_FragColor=vec4(c,a); }` });
    this.wmesh = new THREE.Mesh(new THREE.BufferGeometry(), this.wm); this.wmesh.frustumCulled = false; this.wmesh.renderOrder = 5; this.scene.add(this.wmesh); this.wkey = '';
  }
  syncWater(x0, y0, x1, y1) {
    const w = this.w, key = (x0 >> 3) + ',' + (y0 >> 3); if (!w.wdirty && key === this.wkey) return; this.wkey = key; w.wdirty = false; const P = [], Y = [], I = [], h = (x, y) => w.t(x, y) ? 0 : w.wat(x, y) / 8;
    for (let y = y0 - 9; y <= y1 + 9; y++) for (let x = x0 - 9; x <= x1 + 9; x++) { const v = h(x, y); if (!v) continue; const up = h(x, y + 1) > 0; let ys = y; while (h(x, ys + 1) > 0 && ys < y + 24) ys++; const top = h(x, ys), edge = d => { if (up) return 1; const n = h(x + d, y); return n && !h(x + d, y + 1) ? (v + n) / 2 : v; }, a = y + edge(-1), b = y + edge(1), sf = ys + top, n = P.length / 3; const q = (...p) => { for (const [X, yy, z, s] of p) { P.push(X, yy, z); Y.push(s); } }; q([x, y, -.06, up ? sf : a], [x + 1, y, -.06, up ? sf : b], [x + 1, b, -.06, up ? sf : b], [x, a, -.06, up ? sf : a]); I.push(n, n + 1, n + 2, n, n + 2, n + 3); if (!up) { q([x, a, -.1, a], [x + 1, b, -.1, b], [x + 1, b, ZM, b], [x, a, ZM, a]); I.push(n + 4, n + 5, n + 6, n + 4, n + 6, n + 7); } }
    const g = this.wmesh.geometry; g.dispose(); const G = this.wmesh.geometry = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('aY', new THREE.Float32BufferAttribute(Y, 1)); G.setIndex(I); this.wmesh.visible = I.length > 0;
  }
  // ---- repeated props live in instanced pools, refilled when the view changes
  pool(name) { let p = this.pools[name]; if (p) return p; const [kind, v] = name.split(':'), parts = PROPS[kind](+v || 0); p = this.pools[name] = []; for (const k in parts) { const m = parts[k].mesh(M[k]), cap = /tuft/.test(kind) ? 900 : /ore|gem|pebble/.test(kind) ? 420 : /platform|lamp/.test(kind) ? 320 : 200, I = new THREE.InstancedMesh(m.geometry, M[k], cap); I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.setColorAt(0, new C(1, 1, 1)); I.castShadow = !/glow|lumi/.test(k) && !/ore|gem|tuft/.test(kind); I.receiveShadow = k !== 'glow'; I.frustumCulled = false; I.count = 0; p.push(I); this.scene.add(I); } return p; }
  fill(x0, y0, x1, y1) {
    const w = this.w, n = {}, Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V(), s = new V(), c = new C(), ORE = ['#ff8a48', '#e6ebf8', '#4f7dff', '#ffc93d', '#ff86ee'], h = (x, y, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
    const put = (name, x, y, z, k = 1, rz = 0, ry = 0, col) => { const P = this.pool(name), i = n[name] || 0; if (i >= P[0].instanceMatrix.count) return; n[name] = i + 1; Mx.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, rz)), s.set(k, k, k)); for (const I of P) { I.setMatrixAt(i, Mx); I.setColorAt(i, col ? c.set(col) : c.setRGB(1, 1, 1)); } };
    const seen = new Set();
    for (let y = Math.max(1, y0); y <= Math.min(H - 2, y1); y++) for (let x = Math.max(1, x0); x <= Math.min(W - 2, x1); x++) {
      const i = y * W + x, t = w.tile[i], T = TILES[t]; if (T?.ore !== undefined) put(T.ore === 4 ? 'gem' : 'ore', x + .5, y + .5, .02, .84 + h(x, y, 1) * .24, h(x, y, 2) * 6.28, 0, ORE[T.ore]);
      if (!w.tile[i + W]) { if (t === A.SOIL) for (let k = 0; k < 4; k++) put('tuft', x + .12 + k * .25 + (h(x, y, k) - .5) * .16, y + 1, -.08 - ((k * 37 % 4) / 4 + h(x, y, k + 9) * .22) * .95, .75 + h(x, y, k + 20) * .6, 0, h(x, y, k + 5) * 1.2 - .6); else if ((t === A.DUST || t === A.ROCK || t === A.DEEP) && h(x, y, 3) > .72) put('pebble', x + .3 + h(x, y, 4) * .4, y + 1, -.25 - h(x, y, 5) * .7, .6 + h(x, y, 6) * .8, 0, h(x, y, 7) * 6, t === A.DUST ? (y > 128 ? '#e58a5a' : '#a8607a') : '#7a7296'); }
      if (w.wall[i] === B.SOIL && !w.wall[i + W] && !w.tile[i + W]) for (let k = 0; k < 3; k++) put('tuft', x + .17 + k * .33, y + 1, ZM - .15 - h(x, y, k) * .8, .8 + h(x, y, k + 20) * .5, 0, 0, '#9ad0a8');
      const o = w.occ[i]; if (o >= 0 && !seen.has(o)) { seen.add(o); const ob = w.obj.get(o); if (MACHINES[ob.k]) { let m = this.machines.get(o); if (!m) { m = MACHINES[ob.k](); m.k = ob.k; m.o = ob; m.g.position.set(ob.x, ob.y, 0); this.scene.add(m.g); this.machines.set(o, m); } } else if (ob.k === 'tree') put('tree' + Math.min(5, 2 + (ob.d || 0)), ob.x + .5, ob.y, (ob.v - .5) * .3, .92 + ob.v * .2, 0, ob.v * 2 - 1); else if (ob.k === 'flower') put('flower:' + ((ob.v * 4) | 0), ob.x + .5, ob.y, 0, .9 + ob.v * .4, 0, 0); else if (PROPS[ob.k]) put(ob.k, ob.x + .5, ob.y, 0, /cap|shard|pod/.test(ob.k) ? .82 + ob.v * .36 : 1, 0, /cap|shard/.test(ob.k) ? 0 : 0); }
    }
    for (const k in this.pools) for (const I of this.pools[k]) { I.count = n[k] || 0; if (I.count) { I.instanceMatrix.needsUpdate = true; I.instanceColor.needsUpdate = true; } }
    for (const [i, m] of this.machines) if (!seen.has(i) || this.w.obj.get(i) !== m.o) { this.scene.remove(m.g); this.machines.delete(i); if (seen.has(i)) this.stale = true; }
  }
  // ---- particles, beams and cracks
  makeFx() {
    const N = this.N = 260, mk = (mat, geo) => { const I = new THREE.InstancedMesh(geo, mat, N); I.setColorAt(0, new C(1, 1, 1)); I.count = 0; I.frustumCulled = false; this.scene.add(I); return I; };
    this.chip = mk(patch(new THREE.MeshStandardMaterial({ roughness: .6 }), {}), rbox(.16, .16, .16, .04, 1)); this.spark = mk(new THREE.MeshBasicMaterial({ toneMapped: false }), sph(.06, 8, 6)); this.parts = []; this.sparks = [];
    this.cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uRockT: U.uRockT }, vertexShader: 'attribute float aK; varying float vK; varying vec2 vU,vP; void main(){ vK=aK; vU=uv; vec4 w=instanceMatrix*vec4(position,1.); vP=w.xy; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform sampler2D uRockT; varying float vK; varying vec2 vU,vP; void main(){ float r=texture2D(uRockT,vP*.21+.13).z, d=length(vU-.5); float a=(1.-smoothstep(.16,.42,r))*smoothstep(vK*.9,vK*.9-.25,d)*min(1.,vK*3.); gl_FragColor=vec4(vec3(.03,.015,.03),a*.9); }' });
    const g = new THREE.PlaneGeometry(1, 1); this.ck = new THREE.InstancedBufferAttribute(new Float32Array(16), 1); g.setAttribute('aK', this.ck); this.cracks = new THREE.InstancedMesh(g, this.cm, 16); this.cracks.frustumCulled = false; this.cracks.renderOrder = 4; this.cracks.count = 0; this.scene.add(this.cracks);
    const bg = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); bg.rotateZ(Math.PI / 2); bg.translate(.5, 0, 0); this.beams = []; for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false })), h = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); o.visible = h.visible = false; o.frustumCulled = h.frustumCulled = false; this.scene.add(o, h); this.beams.push([o, h]); }
    this.ghost = new THREE.Mesh(rbox(.98, .98, .5, .1), new THREE.MeshBasicMaterial({ color: '#9fffd0', transparent: true, opacity: .28, depthWrite: false })); this.ghost.renderOrder = 7; this.ghost.visible = false; this.scene.add(this.ghost);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(.5, .025, 8, 40), new THREE.MeshBasicMaterial({ color: new C('#ffffff').multiplyScalar(1.5), transparent: true, opacity: .9 })); this.ring.visible = false; this.scene.add(this.ring);
  }
  burst(x, y, color, n = 8, sp = 4, glow = false, z = -.3) { const L = glow ? this.sparks : this.parts; for (let i = 0; i < n && L.length < this.N; i++) { const a = Math.random() * 6.28, v = sp * (.3 + Math.random() * .8); L.push({ x, y, z: z + Math.random() * .3, vx: Math.cos(a) * v, vy: Math.sin(a) * v + sp * .35, vz: (Math.random() - .2) * sp * .4, t: glow ? .25 + Math.random() * .35 : .5 + Math.random() * .5, l: 1, s: .5 + Math.random() * .9, r: Math.random() * 6, c: new C(color).multiplyScalar(glow ? 2.4 : .85 + Math.random() * .3) }); } }
  stepFx(dt) {
    const Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V(), s = new V();
    for (const [L, I, g] of [[this.parts, this.chip, 16], [this.sparks, this.spark, 7]]) { let n = 0; for (let i = L.length - 1; i >= 0; i--) { const a = L[i]; a.l -= dt / a.t; if (a.l <= 0) { L.splice(i, 1); continue; } a.vy -= g * dt; const nx = a.x + a.vx * dt, ny = a.y + a.vy * dt; if (this.w.t(Math.floor(nx), Math.floor(ny)) && a.z < 0) { a.vy *= -.35; a.vx *= .6; } else { a.x = nx; a.y = ny; } a.z += a.vz * dt; if (a.z < -1.1) a.z = -1.1; a.r += dt * 6; } for (const a of L) { if (n >= this.N) break; const k = a.s * Math.min(1, a.l * 2); Mx.compose(p.set(a.x, a.y, a.z), q.setFromEuler(e.set(a.r, a.r * .7, 0)), s.set(k, k, k)); I.setMatrixAt(n, Mx); I.setColorAt(n, a.c); n++; } I.count = n; I.visible = n > 0; if (n) { I.instanceMatrix.needsUpdate = true; I.instanceColor.needsUpdate = true; } }
  }
  beam(i, x0, y0, x1, y1, color, w = .03) { const b = this.beams[i]; if (!b) return; const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); for (const [k, m] of b.entries()) { m.visible = true; m.position.set(x0, y0, -.32); m.rotation.z = a; const r = w * (k ? 3.4 : 1) * (1 + .25 * Math.sin(U.uTime.value * 60 + k)); m.scale.set(L, r, r); m.material.color.set(color).multiplyScalar(k ? 1.2 : 3); } }
  clearBeams() { for (const b of this.beams) b[0].visible = b[1].visible = false; }
  setCracks(list) { const Mx = new THREE.Matrix4(); list = list.slice(0, 16); list.forEach(([x, y, k], i) => { Mx.makeTranslation(x + .5, y + .5, .012); this.cracks.setMatrixAt(i, Mx); this.ck.array[i] = k; }); this.cracks.count = list.length; this.cracks.visible = list.length > 0; this.ck.needsUpdate = true; this.cracks.instanceMatrix.needsUpdate = true; }
  // ---- final image: bloom, film curve, soft edges
  makePost() {
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: true, samples: 4 }); this.mips = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, o)); this.up = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, o)); U.uPrev.value = this.mips[0].texture;
    const mk = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FULL, fragmentShader: 'varying vec2 vU;' + f, depthTest: false, depthWrite: false });
    this.dn = mk('uniform sampler2D t; uniform vec2 p; void main(){ vec3 c=texture2D(t,vU).rgb*4.; c+=texture2D(t,vU+p*vec2(1,1)).rgb+texture2D(t,vU+p*vec2(-1,1)).rgb+texture2D(t,vU+p*vec2(1,-1)).rgb+texture2D(t,vU+p*vec2(-1,-1)).rgb; gl_FragColor=vec4(min(c/8.,vec3(12.)),1.); }', { t: { value: null }, p: { value: new THREE.Vector2() } });
    this.ups = mk('uniform sampler2D t,b; uniform vec2 p; uniform float k; void main(){ vec3 c=texture2D(t,vU+p*vec2(1,1)).rgb+texture2D(t,vU+p*vec2(-1,1)).rgb+texture2D(t,vU+p*vec2(1,-1)).rgb+texture2D(t,vU+p*vec2(-1,-1)).rgb+(texture2D(t,vU+p*vec2(1.6,0)).rgb+texture2D(t,vU-p*vec2(1.6,0)).rgb+texture2D(t,vU+p*vec2(0,1.6)).rgb+texture2D(t,vU-p*vec2(0,1.6)).rgb)*1.; gl_FragColor=vec4(mix(texture2D(b,vU).rgb,c/8.,k),1.); }', { t: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() }, k: { value: .6 } });
    this.fin = mk(`uniform sampler2D t,b; uniform float uHurt,uFade,asp; vec3 film(vec3 x){ x*=.86; vec3 a=x*(2.51*x+.03),d=x*(2.43*x+.59)+.14; return clamp(a/d,0.,1.); }
      void main(){ vec3 c=texture2D(t,vU).rgb, g=texture2D(b,vU).rgb; c=mix(c,g,.11)+max(g-.85,0.)*.28; vec2 q=(vU-.5)*vec2(min(asp,1.6),1.); float v=dot(q,q); c*=1.-.42*smoothstep(.12,.75,v); c=film(c); float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.14); c=mix(c,vec3(.9,.08,.06),uHurt*smoothstep(.05,.5,v)); c*=uFade; c=mix(c*12.92,1.055*pow(max(c,vec3(.0031)),vec3(.41666))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, b: { value: null }, uHurt: { value: 0 }, uFade: { value: 1 }, asp: { value: 1 } });
    this.fs = new THREE.Scene(); this.fq = new THREE.Mesh(tri, this.fin); this.fq.frustumCulled = false; this.fs.add(this.fq); this.fc = new THREE.Camera();
  }
  pass(mat, to) { this.fq.material = mat; this.r.setRenderTarget(to); this.r.render(this.fs, this.fc); }
  // ---- picking and projecting
  ray(px, py) { const v = new V(px / this.vw * 2 - 1, 1 - py / this.vh * 2, .5).unproject(this.cam), o = this.cam.position, d = v.sub(o), t = (-.05 - o.z) / d.z; return [o.x + d.x * t, o.y + d.y * t]; }
  toScreen(x, y, z = -.4) { const v = new V(x, y, z).project(this.cam); return [(v.x * .5 + .5) * this.vw, (.5 - v.y * .5) * this.vh]; }
  draw(time, tod, dt, tx, ty, lamps) {
    U.uTime.value = time; const k = 1 - Math.exp(-dt * 7); this.pos.x += (tx - this.pos.x) * k; this.pos.y += (ty - this.pos.y) * k; const tall = this.tall / this.zoom, dist = tall / 2 / Math.tan(this.cam.fov * Math.PI / 360), pit = .235, hw = tall * this.cam.aspect / 2; this.pos.x = clamp(this.pos.x, hw + .5, W - hw - .5);
    this.shake = Math.max(0, this.shake - dt * 1.6); const sh = this.shake * this.shake * .5; const cx = this.pos.x + (Math.random() - .5) * sh, cy = this.pos.y - this.offs * tall + (Math.random() - .5) * sh; this.cam.position.set(cx, cy + Math.sin(pit) * dist, Math.cos(pit) * dist - .5); this.cam.lookAt(cx, cy, -.5); this.cam.updateMatrixWorld();
    const hh = tall / 2 + 2, x0 = Math.floor(this.pos.x - hw - 2), x1 = Math.ceil(this.pos.x + hw + 2), y0 = Math.floor(cy - hh - 1), y1 = Math.ceil(cy + hh + 2);
    const key = (x0 >> 1) + ',' + (y0 >> 1); if (this.ground.sync(x0, y0, x1, y1, this.boot ? 99 : 3) || key !== this.pkey || this.stale) { this.pkey = key; this.stale = false; this.fill(x0 - 1, y0 - 5, x1 + 1, y1); } this.syncWater(x0, y0, x1, y1);
    for (const m of this.machines.values()) m.tick(time + m.o.v * 9, m.o);
    this.lt = (this.lt || 0) + 1; if (this.lt % 2 || this.boot) { this.light.run(this.w, this.pos.x, cy, lamps); U.uLO.value.set(this.light.x0, this.light.y0); this.lm.needsUpdate = true; }
    this.near += (this.w.lifeNear(this.pos.x) - this.near) * Math.min(1, dt * .8); this.setSky(tod, dt); this.stepFx(dt); const sky = this.pos.y > SEA - 40; this.skyMesh.visible = sky;
    const r = this.r; r.info.reset(); r.setRenderTarget(this.main); r.setClearColor('#05040a', 1); r.clear(); r.render(this.scene, this.cam);
    let s = this.main; for (const [i, t] of this.mips.entries()) { this.dn.uniforms.t.value = s.texture; this.dn.uniforms.p.value.set(.5 / t.width, .5 / t.height); this.pass(this.dn, t); s = t; if (i === 0) U.uPVP.value.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse); }
    let b = this.mips[4]; for (let i = 3; i >= 0; i--) { const u = this.ups.uniforms; u.t.value = b.texture; u.b.value = this.mips[i].texture; u.p.value.set(1 / b.width, 1 / b.height); this.pass(this.ups, this.up[i]); b = this.up[i]; }
    const f = this.fin.uniforms; f.t.value = this.main.texture; f.b.value = b.texture; f.asp.value = this.cam.aspect; this.pass(this.fin, null);
  }
  icons(ids, px = 96) { // one sheet with every item, in the order given
    const n = ids.length, cols = 8, rows = Math.ceil(n / cols), rt = new THREE.WebGLRenderTarget(cols * px, rows * px, { samples: 4, type: THREE.HalfFloatType }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-.5, cols - .5, .5, -rows + .5, -10, 20), keep = [U.uIcon.value, U.uAmb.value.clone(), U.uRefl.value]; U.uIcon.value = 1; U.uAmb.value.setRGB(1.15, 1.15, 1.2); U.uRefl.value = 0;
    sc.environment = this.env; const l = new THREE.DirectionalLight('#fff3e0', 3.0); l.position.set(-3, 5, 6); sc.add(l); ids.forEach((id, i) => { const g = itemModel(id), h = new THREE.Group(); h.add(g); h.scale.setScalar(.62); h.position.set(i % cols, -Math.floor(i / cols), 0); h.rotation.set(.38, -.5, 0); if (/drill|blade|gun|jet|head|hull/.test(id)) h.rotation.set(.1, -.25, 0); sc.add(h); });
    const r = this.r, out = new THREE.WebGLRenderTarget(cols * px, rows * px); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(sc, cam);
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, vertexShader: FULL, fragmentShader: 'varying vec2 vU; uniform sampler2D t; void main(){ vec4 c=texture2D(t,vU); vec3 x=c.rgb*.9; x=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.); gl_FragColor=vec4(pow(x,vec3(.4545)),c.a); }', depthTest: false, blending: THREE.NoBlending }); this.pass(m, out); const b = new Uint8Array(cols * px * rows * px * 4); r.readRenderTargetPixels(out, 0, 0, cols * px, rows * px, b); r.setRenderTarget(null);
    const c = document.createElement('canvas'); c.width = cols * px; c.height = rows * px; const im = c.getContext('2d').createImageData(c.width, c.height); for (let y = 0; y < c.height; y++) im.data.set(b.subarray((c.height - 1 - y) * c.width * 4, (c.height - y) * c.width * 4), y * c.width * 4); c.getContext('2d').putImageData(im, 0, 0); rt.dispose(); out.dispose(); U.uIcon.value = keep[0]; U.uAmb.value.copy(keep[1]); U.uRefl.value = keep[2];
    return { url: c.toDataURL(), cols, rows };
  }
}
