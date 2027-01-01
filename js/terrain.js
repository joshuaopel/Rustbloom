// Turns tiles into soft, bevelled 3D ground. Each tile is split in four corners and every corner looks at its neighbours.
import * as THREE from './three.js';
import { W, H, A, B, TILES, WALLS, SEA, thin, flat, upright } from './data.js';
import { CH, CX, CY } from './world.js';
import { U, patch } from './shade.js';
export const ZF = 0, ZM = -1.2, ZB = -2.3;          // front of the ground, back of the walking lane, back of the walls

const fpars = /* glsl */`
precision highp usampler2D; uniform usampler2D uTiles; uniform sampler2D uSol,uRockT,uSoftT; uniform vec3 uZone[15]; uniform float uLife; flat varying float vT;
bool isNat(int i){ return i>0&&(i<12||(i>18&&i<22)); }
float h21(vec2 p){ p=fract(p*vec2(127.31,311.77)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
uvec4 tl(ivec2 c){ return texelFetch(uTiles,clamp(c,ivec2(0),ivec2(${W - 1},${H - 1})),0); }
void zone(vec2 p,out vec3 a,out vec3 b,out vec3 c){ float D=${SEA + 6}.-p.y+1.6*sin(p.x*.21)+.7*sin(p.x*.53+2.); float s[5]=float[5](-99.,24.,54.,86.,118.); a=uZone[0];b=uZone[1];c=uZone[2];
  for(int i=1;i<5;i++){ float k=smoothstep(-1.1,1.1,D-s[i]); a=mix(a,uZone[i*3],k); b=mix(b,uZone[i*3+1],k); c=mix(c,uZone[i*3+2],k); } }
void ground(int id,vec2 p,vec2 cell,float topd,bool wall,inout vec3 al,inout float ro,inout float me,inout vec2 n,inout vec3 em){
  vec3 a,b,c; zone(vW.xy,a,b,c); vec4 r=texture2D(uRockT,p*.155), s=texture2D(uSoftT,p*.11); vec2 rn=r.xy*2.-1., sn=s.xy*2.-1.; vec2 f=fract(p), q=min(f,1.-f); float hs=h21(cell);
  me=0.; ro=.85;
  if(id==${A.DUST}){ float y=p.y*.62+.34*sin(p.x*.5)+.12*sin(p.x*1.5+1.), i=floor(y), w=fract(y); al=mix(a,b,smoothstep(.46,.54,w)*(1.-smoothstep(.96,1.,w))); al*=.93+.14*h21(vec2(i,3.)); al=mix(al,c,.55*step(.5,h21(vec2(i,7.)))*(1.-smoothstep(.035,.06,abs(w-.5)))); al*=.90+.2*s.z;
    vec2 g=p/1.15,m=floor(g),k=fract(g)-.5; float h=h21(m+.5); if(h>.55){ vec2 o=(vec2(h21(m+7.1),h21(m+3.7))-.5)*.5; float R=.06+.08*h21(m+1.3),d=length((k-o)*vec2(.8,1.)); float e=1.-smoothstep(R-.03,R,d); al=mix(al,mix(c,vec3(.55),.2),e); n+=(k-o)/R*e*.7; } n+=sn*.34; ro=.92; }
  else if(id==${A.SOIL}){ al=mix(vec3(.19,.075,.038),vec3(.27,.115,.055),s.z); al=mix(al,vec3(.42,.22,.11),step(.86,r.w)*smoothstep(.3,.7,r.z)*.7); n+=sn*.4; ro=.9; }
  else if(id==${A.ROCK}){ vec3 k=mix(b,vec3(.30,.28,.40),.58); al=k*(.72+.42*r.w)*(.42+.58*r.z); al=mix(al,c,.10*s.z); n+=rn*.85+sn*.12; ro=.72; }
  else if(id==${A.DEEP}){ vec4 v=texture2D(uRockT,p*.10+.37); vec3 k=mix(b,vec3(.07,.075,.17),.62); al=k*(.65+.6*v.w)*(.35+.65*v.z); n+=(v.xy*2.-1.)*.9+rn*.25; ro=.46; me=.15; }
  else if(id==${A.ICE}){ vec4 v=texture2D(uRockT,p*.085+.2); al=mix(vec3(.28,.62,.80),vec3(.66,.93,1.),v.z*.5+.5*s.z); al=mix(vec3(.90,1.,1.),al,smoothstep(.0,.35,v.z)); n+=(v.xy*2.-1.)*.35+sn*.12; ro=.07; em+=al*.05; }
  else if(id==${A.CORE}){ al=vec3(.03,.025,.04)*(.5+r.w); n+=rn; ro=.4; em+=vec3(2.2,.5,.08)*(1.-smoothstep(.0,.35,r.z))*(.6+.4*sin(uTime*.9+r.w*20.)); }
  else if(id==${A.PLATE}||id==${A.GILT}){ bool g=id==${A.GILT}; al=g?vec3(1.,.68,.22):vec3(.66,.71,.80); al*=.92+.12*hs; me=1.; ro=g?.16:.2; float e=min(q.x,q.y), k=1.-smoothstep(.0,.055,e); vec2 d=q.x<q.y?vec2(f.x<.5?-1.:1.,0.):vec2(0.,f.y<.5?-1.:1.); n+=d*k*.8; al*=1.-.55*(1.-smoothstep(.0,.022,e));
    vec2 v=q-vec2(.14); float R=length(v); if(R<.05){ vec2 o=(f-vec2(f.x<.5?.14:.86,f.y<.5?.14:.86))/.05; n+=o*.8; al*=1.06; }
    if(g){ float dd=abs(f.x-.5)+abs(f.y-.5); float k2=smoothstep(.30,.27,dd); n+=(f-.5)*k2*1.6; } else if(hs>.72){ float z=step(.28,f.x)*step(f.x,.72)*step(.28,f.y)*step(f.y,.72), l=fract(f.y*9.); n.y+=z*(l<.5?.7:-.5); al*=1.-.45*z*step(.5,l); } else { ro+=.10*s.w; } }
  else if(id==${A.BRICK}){ vec2 g=p*vec2(1.5,3.); float rw=floor(g.y); g.x+=.5*mod(rw,2.); vec2 i=vec2(floor(g.x),rw),k=fract(g),e=min(k,1.-k)/vec2(1.5,3.); float d=min(e.x,e.y), h=h21(i+.3), m=smoothstep(.018,.035,d); al=mix(vec3(.62,.47,.40),mix(vec3(.72,.24,.14),vec3(.86,.40,.22),h)*(.9+.2*s.z),m); vec2 dn=e.x<e.y?vec2(k.x<.5?-1.:1.,0.):vec2(0.,k.y<.5?-1.:1.); n+=dn*(1.-smoothstep(.03,.075,d))*m*.8+sn*.2; ro=mix(.95,.58,m); }
  else if(id==${A.WOOD}){ float rw=floor(p.y*2.), x=p.x+rw*.5, l=fract(p.y*2.); vec2 i=vec2(floor(x*.5),rw); float gr=texture2D(uSoftT,vec2(p.x*.05+h21(i),p.y*.9)).z, e=min(l,1.-l)*.5, ex=min(fract(x*.5),1.-fract(x*.5))*2.; al=mix(vec3(.50,.25,.11),vec3(.74,.43,.20),gr)*(.84+.3*h21(i)); float m=smoothstep(.0,.028,min(e,ex)); al*=.35+.65*m; n.y+=(l<.5?-1.:1.)*(1.-smoothstep(.0,.07,e))*.6; ro=.55; }
  else if(id==${A.PANEL}){ float e=min(q.x,q.y),k=smoothstep(.09,.12,e); al=mix(vec3(.5,.52,.6),vec3(1.,.95,.85),k); me=1.-k; ro=.25; em+=vec3(2.1,1.65,1.05)*k*(.85+.15*s.z); }
  else if(id==${A.RUIN}){ float e=min(q.x,q.y); al=mix(vec3(.13,.36,.33),vec3(.24,.52,.46),s.z)*(.45+.55*smoothstep(.0,.05,e)); ro=.34; me=.45; n+=(q.x<q.y?vec2(f.x<.5?-1.:1.,0.):vec2(0.,f.y<.5?-1.:1.))*(1.-smoothstep(.02,.09,e))*.7; vec2 g=abs(f-.5); float rg=abs(max(g.x,g.y)-.22), ln=step(.35,hs)*(1.-smoothstep(.018,.03,rg))*step(.25,fract(hs*7.)+step(.1,abs(f.x-.5))); em+=vec3(.08,.95,.75)*ln*(.55+.45*sin(uTime*1.2+hs*30.)); }
  else if(id==${A.CLAY}){ float y=p.y*1.15+.22*sin(p.x*.8), i=floor(y); al=mix(vec3(.52,.20,.135),vec3(.64,.28,.19),h21(vec2(i,5.)))*(.82+.36*s.z); al=mix(al,vec3(.76,.42,.30),.5*(1.-smoothstep(.03,.07,abs(fract(y)-.5)))); n+=sn*.5; ro=.62; }
  else if(id==${A.SAND}){ float w=sin(p.y*9.+sin(p.x*1.3)*1.6+s.z*3.); al=mix(vec3(.86,.60,.27),vec3(.98,.78,.44),.5+.35*w+.3*(s.z-.5)); al*=.93+.12*s.w; n.y+=cos(p.y*9.+sin(p.x*1.3)*1.6+s.z*3.)*.22; n+=sn*.25; ro=.95; }
  else if(id==${A.ROOF}){ vec2 g=p*vec2(3.,3.); float rw=floor(g.y); g.x+=.5*mod(rw,2.); vec2 i=vec2(floor(g.x),rw),k=fract(g)-vec2(.5,0.); float h=h21(i+.7), sc=k.y-(.30-sqrt(max(0.,.25-k.x*k.x))*.62), lip=smoothstep(-.02,.05,sc); al=mix(vec3(.36,.06,.03),mix(vec3(.72,.16,.07),vec3(.92,.30,.14),h),lip); al*=mix(.45,1.,smoothstep(.0,.16,sc))*(1.-.3*smoothstep(.75,1.,k.y)); n+=vec2(k.x*1.2,.7-k.y*.9)*lip; ro=.45; }
  else if(id==${A.SBRICK}){ vec2 g=p*vec2(1.,2.); float rw=floor(g.y); g.x+=.5*mod(rw,2.); vec2 i=vec2(floor(g.x),rw),k=fract(g),e=min(k,1.-k)/vec2(1.,2.); float d=min(e.x,e.y),h=h21(i+.9),m=smoothstep(.015,.035,d); al=mix(vec3(.20,.18,.24),mix(vec3(.40,.36,.47),vec3(.56,.51,.62),h)*(.86+.28*s.z),m); vec2 dn=e.x<e.y?vec2(k.x<.5?-1.:1.,0.):vec2(0.,k.y<.5?-1.:1.); n+=dn*(1.-smoothstep(.03,.085,d))*m*.8+sn*.25; ro=mix(.95,.6,m); }
  else if(id==29){ float l=fract(p.y*4.), e=min(f.y,1.-f.y); al=mix(vec3(.07,.16,.62),vec3(.15,.34,.95),step(.5,l)); me=.75; ro=.38; n.y+=(l<.5?.28:-.28)*smoothstep(.5,.3,abs(l-.5)); em+=vec3(.05,.25,1.1)*(1.-smoothstep(.02,.05,abs(f.y-.5))); }
  else if(id==30){ float w=sin(p.y*7.-uTime*2.2+p.x*2.)*.5+.5; al=vec3(.85,.25,.80); ro=.1; em+=mix(vec3(.55,.08,.75),vec3(1.7,.55,1.5),w*w)*(.75+.25*sin(uTime*5.+p.y*20.)); n+=vec2(0.,cos(p.y*14.))*.2; }
  else { al=vec3(.5); }
  if(id==${A.SOIL}&&topd<.62){ float w=.26+.10*abs(sin(p.x*3.3))+.07*sin(p.x*7.7+cell.y), k=1.-smoothstep(w-.02,w+.02,topd); vec3 g=mix(vec3(.16,.46,.10),vec3(.50,.80,.16),.35+.65*s.z); if(wall) g=mix(vec3(.07,.34,.17),vec3(.20,.55,.22),s.z); al=mix(al*(.55+.45*smoothstep(w,w+.22,topd)),g,k); n=mix(n,sn*.5,k); ro=mix(ro,.68,k); }
  if((id==${A.DUST}||id==${A.CLAY})&&topd<.3){ float w=.13+.05*sin(p.x*2.6+1.); al=mix(al,mix(c,vec3(1.,.82,.62),.3),(1.-smoothstep(w-.03,w+.03,topd))*.75); }
}`;
const color = /* glsl */`
  bool isW=vT>31.5; int id=int(mod(vT,32.)+.5); vec3 gn=normalize(vWN); vec2 inn=vW.xy-gn.xy*.12; ivec2 ce=ivec2(floor(inn)); vec2 pc=vW.xy-gn.xy*vW.z;
  bool nat=isNat(id); if(nat){ vec2 w=inn+(vec2(texture2D(uSoftT,vW.xy*.09+.3).z,texture2D(uSoftT,vW.yx*.09+.71).z)-.5)*1.5; uvec4 k=tl(ivec2(floor(w))); int o=int(isW?k.g:k.r); ${/* wall ids map onto tile looks */''}
    if(isW) o=o==${B.DUST}?${A.DUST}:o==${B.SOIL}?${A.SOIL}:o==${B.ROCK}?${A.ROCK}:o==${B.DEEP}?${A.DEEP}:o==${B.ICE}?${A.ICE}:0; if((o>=${A.COPPER}&&o<=${A.PRISM})||o==${A.COAL}) o=vW.y<78.?${A.DEEP}:${A.ROCK}; if(isNat(o)&&id!=${A.SOIL}&&o!=${A.SOIL}) id=o; }
  if((id>=${A.COPPER}&&id<=${A.PRISM})||id==${A.COAL}) id=vW.y<78.?${A.DEEP}:${A.ROCK};
  uvec4 up=tl(ce+ivec2(0,1)); bool open=isW?up.g==0u:up.r==0u; float topd=open?(gn.y>.55?0.:float(ce.y)+1.-vW.y):9.;
  vec3 gA=vec3(1.),gE=vec3(0.); float gR=.8,gM=0.; vec2 gN=vec2(0.); ground(id,pc,vec2(ce)+(isW?vec2(40.,9.):vec2(0.)),topd,isW,gA,gR,gM,gN,gE);
  float gAO=1.; if(isW){ vec2 sz=vec2(${W}.,${H}.); float s=(texture2D(uSol,(vW.xy+vec2(-.3,.45))/sz).r+texture2D(uSol,(vW.xy+vec2(.35,.35))/sz).r+texture2D(uSol,(vW.xy+vec2(-.45,-.2))/sz).r+texture2D(uSol,(vW.xy+vec2(.25,-.4))/sz).r)*.25; gAO=mix(1.,.28,smoothstep(.0,.8,s)); float gy=dot(gA,vec3(.3,.5,.2)); if(nat){ float gr=step(topd,.5)*float(id==2); gA=mix(mix(vec3(gy),gA,.8)*.30,gA*.62,gr); gN*=.45; } else { gA*=.55; gN*=.8; } gE*=.4; gR=min(1.,gR+.15); } else { gAO=mix(.45,1.,smoothstep(-1.2,-.35,vW.z)); if(nat){ float rim=smoothstep(.98,.80,gn.z)*smoothstep(-.3,-.02,vW.z); gA=mix(gA,gA*1.5+.05,rim*.75); } }
  diffuseColor.rgb=gA;`;
const surface = /* glsl */`
  { vec3 N=normalize(vWN), T=normalize(abs(N.x)>.7?vec3(0.,0.,-N.x):vec3(1.,0.,0.)-N*N.x), Bn=cross(N,T); if(abs(N.x)>.7) Bn=vec3(0.,1.,0.); normal=normalize((viewMatrix*vec4(normalize(N+T*gN.x+Bn*gN.y),0.)).xyz); }
  roughnessFactor=clamp(gR,.05,1.); metalnessFactor=gM;`;
export const groundMat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1 }), { key: 'ground', fpars, vpars: 'attribute float aT; flat varying float vT;', vert: 'vT=aT;', color, surface, emit: 'totalEmissiveRadiance+=gE;', at: 'vW.xy+vWN.xy*.42', ao: 'gAO' });
export const glassMat = patch(new THREE.MeshStandardMaterial({ color: '#c9f4ff', roughness: .05, metalness: .1, transparent: true, opacity: .2, envMapIntensity: 1.6, depthWrite: false }), { key: 'pane', vpars: 'attribute float aT;', color: 'vec2 gf=fract(vW.xy-vWN.xy*.1),gq=min(gf,1.-gf); float ge=1.-smoothstep(.03,.07,min(gq.x,gq.y)); float gs=smoothstep(.06,.0,abs(fract((gf.x+gf.y)*.5+.1)-.42))*.35; diffuseColor.a=clamp(diffuseColor.a+ge*.5+gs+.3*pow(1.-abs(vWN.z),2.),0.,1.);', at: 'vW.xy' });

const hash = (x, y, k) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + k * 1274126177 | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const ARC = 5, profile = b => [[0, -b, 1, 0], [b * .29, -b * .29, .72, .72], [b, 0, 0, 1]]; // inset, z, sideways, forward
const BEV = { nat: profile(.17), built: profile(.05) };
const look = [0, A.DUST, A.SOIL, A.ROCK, A.DEEP, A.ICE, A.PLATE, A.BRICK, A.WOOD, A.GLASS, A.RUIN, A.SBRICK]; // wall id to tile look

class Buf { constructor() { this.p = []; this.n = []; this.t = []; this.i = []; } get c() { return this.p.length / 3; }
  v(x, y, z, a, b, c, t) { this.p.push(x, y, z); this.n.push(a, b, c); this.t.push(t); return this.p.length / 3 - 1; }
  tri(a, b, c) { const P = this.p, N = this.n, q = (i, k) => P[i * 3 + k], ux = q(b, 0) - q(a, 0), uy = q(b, 1) - q(a, 1), uz = q(b, 2) - q(a, 2), vx = q(c, 0) - q(a, 0), vy = q(c, 1) - q(a, 1), vz = q(c, 2) - q(a, 2), d = (uy * vz - uz * vy) * (N[a * 3] + N[b * 3] + N[c * 3]) + (uz * vx - ux * vz) * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + (ux * vy - uy * vx) * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]); d >= 0 ? this.i.push(a, b, c) : this.i.push(a, c, b); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 1)); g.setIndex(this.c > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g; } }

export function buildChunk(w, cx, cy) {
  const op = new Buf(), gl = new Buf();
  const T = (x, y) => { const t = w.t(x, y); return thin(t) ? 0 : t; }, WA = (x, y) => w.wl(x, y);
  const layer = (wall) => {
    const get = wall ? WA : T, built = v => wall ? WALLS[v]?.built : TILES[v]?.built, clear = v => wall ? v === B.GLASS : v === A.GLASS, z0 = wall ? ZM : ZF, z1 = wall ? ZB : ZM, jc = new Map();
    const jit = (x, y) => { const k = y * 4096 + x; let j = jc.get(k); if (!j) { const q = [get(x, y), get(x - 1, y), get(x, y - 1), get(x - 1, y - 1)]; j = q.some(v => v && built(v)) ? [0, 0] : [(hash(x, y, 1 + wall) - .5) * .26, (hash(x, y, 3 + wall) - .5) * .13]; jc.set(k, j); } return j; };
    for (let y = cy * CH; y < (cy + 1) * CH; y++) for (let x = cx * CH; x < (cx + 1) * CH; x++) {
      const id = get(x, y); if (!id) continue; if (wall) { const t = T(x, y); if (t && !TILES[t].clear && T(x - 1, y) && T(x + 1, y) && T(x, y - 1) && T(x, y + 1)) continue; } // hidden behind solid ground
      const cl = clear(id), out = cl ? gl : op, sol = (a, b) => { const v = get(a, b); return v && (cl || !clear(v)); }, code = (wall ? look[id] + 32 : id), bt = built(id), bev = bt ? BEV.built : BEV.nat, r = bt ? .08 : .36;
      const j00 = jit(x, y), j10 = jit(x + 1, y), j01 = jit(x, y + 1), j11 = jit(x + 1, y + 1), mid = wall && built(id) && (upright(w.t(x, y)) || w.objAt(x, y)?.k === 'door'), uL = mid && !WA(x - 1, y) && WA(x + 1, y) ? .5 : 0, uR = mid && !WA(x + 1, y) && WA(x - 1, y) ? .5 : 1, P = (u, v) => { u = uL + (uR - uL) * u; const a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v; return [x + u + j00[0] * a + j10[0] * b + j01[0] * c + j11[0] * d, y + v + j00[1] * a + j10[1] * b + j01[1] * c + j11[1] * d]; };
      const L = sol(x - 1, y), R = sol(x + 1, y), D = sol(x, y - 1), Up = sol(x, y + 1);
      const quad = (u0, v0, u1, v1) => { const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const p = P(u, v); return out.v(p[0], p[1], z0, 0, 0, 1, code); }); out.tri(q[0], q[1], q[2]); out.tri(q[0], q[2], q[3]); };
      if (L && R && D && Up && sol(x - 1, y - 1) && sol(x + 1, y - 1) && sol(x - 1, y + 1) && sol(x + 1, y + 1)) { quad(0, 0, 1, 1); continue; }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const nh = sx < 0 ? L : R, nv = sy < 0 ? D : Up, nd = sol(x + sx, y + sy); if (nh && nv && nd) { sx < 0 ? sy < 0 ? quad(0, 0, .5, .5) : quad(0, .5, .5, 1) : sy < 0 ? quad(.5, 0, 1, .5) : quad(.5, .5, 1, 1); continue; }
        let S, pre, post, skirt = true; // S: outline points and their outward direction, in the corner's own frame
        if (nh && nv) { S = []; for (let i = 0; i <= ARC; i++) { const a = i / ARC * Math.PI / 2; S.push([.5, .5, Math.sin(a), Math.cos(a)]); } pre = [[.5, 0]]; post = [[0, .5]]; skirt = false; S = S.map(([a, b, n, m]) => [a, b, m, n]).reverse(); }
        else if (!nh && !nv) { S = [[.5, 0, 1, 0]]; for (let i = 0; i <= ARC; i++) { const a = i / ARC * Math.PI / 2; S.push([.5 - r + Math.cos(a) * r, .5 - r + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } S.push([0, .5, 0, 1]); pre = []; post = []; }
        else if (!nh) { S = [[.5, 0, 1, 0], [.5, .5, 1, 0]]; pre = []; post = [[0, .5]]; } else { S = [[.5, .5, 0, 1], [0, .5, 0, 1]]; pre = [[.5, 0]]; post = []; }
        const V = (u, v, z, a, b, c) => { const p = P(.5 + sx * u, .5 + sy * v); return out.v(p[0], p[1], z, a * sx, b * sy, c, code); };
        const rings = bev.map(([d, z, s, f]) => S.map(([u, v, a, b]) => V(u - a * d, v - b * d, z0 + z, a * s, b * s, f)));
        for (let k = 0; k < 2; k++) for (let i = 0; i < S.length - 1; i++) { const a = rings[k][i], b = rings[k][i + 1], c = rings[k + 1][i + 1], d = rings[k + 1][i]; out.tri(a, b, c); out.tri(a, c, d); }
        const c0 = V(0, 0, z0, 0, 0, 1), ed = [...pre.map(([u, v]) => V(u, v, z0, 0, 0, 1)), ...rings[2], ...post.map(([u, v]) => V(u, v, z0, 0, 0, 1))]; for (let i = 0; i < ed.length - 1; i++) out.tri(c0, ed[i], ed[i + 1]);
        if (skirt) { const top = S.map(([u, v, a, b]) => V(u, v, z0 - bev[2][0], a, b, 0)), bot = S.map(([u, v, a, b]) => V(u, v, z1, a, b, 0)); for (let i = 0; i < S.length - 1; i++) { out.tri(top[i], top[i + 1], bot[i + 1]); out.tri(top[i], bot[i + 1], bot[i]); } }
      }
    }
  };
  layer(0); layer(1);
  // thin walls: a slab through the middle of the tile, with a rail where it starts and ends
  const box = (out, x0, x1, y0, y1, z0, z1, code, top, bot, c = .03) => { const q = (n, ...p) => { const v = p.map(a => out.v(a[0], a[1], a[2], n[0], n[1], n[2], code)); out.tri(v[0], v[1], v[2]); out.tri(v[0], v[2], v[3]); }, k = .7071; q([0, 0, 1], [x0 + c, y0, z0], [x1 - c, y0, z0], [x1 - c, y1, z0], [x0 + c, y1, z0]); q([-k, 0, k], [x0, y0, z0 - c], [x0 + c, y0, z0], [x0 + c, y1, z0], [x0, y1, z0 - c]); q([k, 0, k], [x1 - c, y0, z0], [x1, y0, z0 - c], [x1, y1, z0 - c], [x1 - c, y1, z0]); q([-1, 0, 0], [x0, y0, z1], [x0, y0, z0 - c], [x0, y1, z0 - c], [x0, y1, z1]); q([1, 0, 0], [x1, y0, z0 - c], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0 - c]); if (top) q([0, 1, 0], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]); if (bot) q([0, -1, 0], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); };
  // thin floors: a slab along the top of the tile, resting on a footing, a wall or a small beam
  const plank = (out, x0, x1, y0, y1, z0, z1, code, l, r, c = .035) => { const q = (n, ...p) => { const v = p.map(a => out.v(a[0], a[1], a[2], n[0], n[1], n[2], code)); out.tri(v[0], v[1], v[2]); out.tri(v[0], v[2], v[3]); }, k = .7071; q([0, 0, 1], [x0, y0 + c, z0], [x1, y0 + c, z0], [x1, y1 - c, z0], [x0, y1 - c, z0]); q([0, k, k], [x0, y1 - c, z0], [x1, y1 - c, z0], [x1, y1, z0 - c], [x0, y1, z0 - c]); q([0, -k, k], [x0, y0, z0 - c], [x1, y0, z0 - c], [x1, y0 + c, z0], [x0, y0 + c, z0]); q([0, 1, 0], [x0, y1, z0 - c], [x1, y1, z0 - c], [x1, y1, z1], [x0, y1, z1]); q([0, -1, 0], [x0, y0, z0 - c], [x1, y0, z0 - c], [x1, y0, z1], [x0, y0, z1]); if (l) q([-1, 0, 0], [x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]); if (r) q([1, 0, 0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]); };
  const slab = (t, x, y) => { const D = TILES[t], g = D.look === A.GLASS, L = !flat(w.t(x - 1, y)), R = !flat(w.t(x + 1, y)), dn = w.t(x, y - 1), st = w.stub(x, y); plank(g ? gl : op, x, x + 1, y + .74, y + 1, g ? -.06 : -.015, ZM, D.look, L, R); if (g) { plank(op, x, x + 1, y + .72, y + 1, -.01, -.1, D.trim, L, R); plank(op, x, x + 1, y + .72, y + 1, ZM + .1, ZM, D.trim, L, R); }
    if (L) plank(op, x, x + .1, y + .7, y + 1, 0, ZM, D.trim, 1, 1); if (R) plank(op, x + .9, x + 1, y + .7, y + 1, 0, ZM, D.trim, 1, 1); if (st) { const k = st > 0 ? TILES[st].look : D.trim; box(k === A.GLASS ? gl : op, x + .36, x + .64, y, y + .74, -.03, ZM, k, 0, 0); } else if (dn && !thin(dn)) plank(op, x, x + 1, y, y + .74, -.05, ZM, A.SBRICK, 1, 1, .01); else if (!g && (x & 1)) plank(op, x + .42, x + .58, y + .62, y + .75, -.06, ZM, D.trim, 1, 1, .02); };
  for (let y = cy * CH; y < (cy + 1) * CH; y++) for (let x = cx * CH; x < (cx + 1) * CH; x++) { const t = w.t(x, y); if (!thin(t)) continue; if (flat(t)) { slab(t, x, y); continue; } const D = TILES[t], up = w.t(x, y + 1), dn = w.t(x, y - 1), T1 = !thin(up), B1 = !upright(dn), g = D.look === A.GLASS, y0 = y + (B1 ? .09 : 0), y1 = y + (T1 ? .91 : 1);
    if (g) { box(gl, x + .41, x + .59, y0, y1, -.06, ZM, D.look, 0, 0); box(op, x + .37, x + .63, y0, y1, -.02, -.1, D.trim, 0, 0); box(op, x + .37, x + .63, y0, y1, ZM + .1, ZM, D.trim, 0, 0); } else box(op, x + .36, x + .64, y0, y1, -.03, ZM, D.look, 0, 0); if (T1) box(op, x + .3, x + .7, y + .88, y + 1, -.005, ZM, D.trim, !up, 1, .04); if (B1) box(op, x + .3, x + .7, y, y + .12, -.005, ZM, D.trim, 1, !dn, .04); } return { op: op.c ? op.geo() : null, gl: gl.c ? gl.geo() : null };
}
export class Ground {
  constructor(scene) { this.g = new THREE.Group(); scene.add(this.g); this.m = new Map(); this.list = ''; }
  attach(w) { for (const c of this.m.values()) this.drop(c); this.m.clear(); this.w = w; w.all(); const n = W * H; this.td = new Uint8Array(n * 4); this.sd = new Uint8Array(n); this.tt?.dispose(); this.st?.dispose();
    this.tt = new THREE.DataTexture(this.td, W, H, THREE.RGBAIntegerFormat, THREE.UnsignedByteType); this.tt.internalFormat = 'RGBA8UI'; this.tt.minFilter = this.tt.magFilter = THREE.NearestFilter; this.st = new THREE.DataTexture(this.sd, W, H, THREE.RedFormat); this.st.minFilter = this.st.magFilter = THREE.LinearFilter; U.uTiles.value = this.tt; U.uSol.value = this.st; }
  drop(c) { for (const k of ['a', 'b']) if (c[k]) { this.g.remove(c[k]); c[k].geometry.dispose(); } }
  sync(x0, y0, x1, y1, budget) { // build what the camera can see; returns true when the visible set changed
    const w = this.w; if (w.tex) { const { td, sd } = this; for (let i = 0, p = 0; i < sd.length; i++, p += 4) { const t = w.tile[i]; td[p] = thin(t) ? 0 : t; td[p + 1] = w.wall[i]; sd[i] = t && !TILES[t].clear && !thin(t) ? 255 : 0; } this.tt.needsUpdate = this.st.needsUpdate = true; w.tex = false; }
    const a = Math.max(0, x0 >> 4), b = Math.min(CX - 1, x1 >> 4), c = Math.max(0, y0 >> 4), d = Math.min(CY - 1, y1 >> 4); let ch = false, n = 0; const vis = new Set();
    for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) { const k = y * CX + x; vis.add(k); let e = this.m.get(k); if (e && !w.dirty.has(k)) { if (!e.on) { e.on = true; for (const q of ['a', 'b']) if (e[q]) e[q].visible = true; ch = true; } continue; } if (n >= budget && !(e && n < budget + 2)) continue; n++; w.dirty.delete(k); if (e) this.drop(e); const g = buildChunk(w, x, y); e = { on: true }; if (g.op) { e.a = new THREE.Mesh(g.op, groundMat); e.a.castShadow = e.a.receiveShadow = true; this.g.add(e.a); } if (g.gl) { e.b = new THREE.Mesh(g.gl, glassMat); e.b.renderOrder = 6; this.g.add(e.b); } this.m.set(k, e); ch = true; }
    for (const [k, e] of this.m) if (!vis.has(k) && e.on) { e.on = false; for (const q of ['a', 'b']) if (e[q]) e[q].visible = false; ch = true; }
    if (this.m.size > 90) for (const [k, e] of this.m) if (!e.on) { this.drop(e); this.m.delete(k); if (this.m.size < 60) break; }
    this.missing = n >= budget; return ch;
  }
}
