// Shared lighting. Every material reads the same tile light map, so lamps, daylight and reflections agree everywhere.
import * as THREE from './three.js';
import { W, H } from './data.js';
import { LW, LH } from './world.js';
const C = THREE.Color, blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
export const U = {
  uLM: { value: null }, uLO: { value: new THREE.Vector2() }, uTime: { value: 0 }, uAmb: { value: new C(1, 1, 1) }, uFloor: { value: new C(.02, .022, .04) }, uIcon: { value: 0 },
  uPrev: { value: blank }, uPVP: { value: new THREE.Matrix4() }, uRefl: { value: 1 }, uTiles: { value: null }, uSol: { value: null }, uRockT: { value: null }, uSoftT: { value: null }, uZone: { value: [] }, uLife: { value: 0 }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new C(1, 1, 1) },
};
export const LIGHT = /* glsl */`
uniform sampler2D uLM,uPrev; uniform vec2 uLO; uniform float uTime,uIcon,uRefl; uniform vec3 uAmb,uFloor; uniform mat4 uPVP;
vec4 lm1(vec2 p){ vec4 c=texture2D(uLM,(p-uLO)/vec2(${LW}.,${LH}.)); return c*c*2.; }
vec4 lightAt(vec2 p,out vec2 g){                    // soft four-tap read; the slope tells us where the light comes from
  vec4 a=lm1(p+vec2(-.45,-.45)),b=lm1(p+vec2(.45,-.45)),c=lm1(p+vec2(-.45,.45)),d=lm1(p+vec2(.45,.45)),s=(a+b+c+d)*.25; vec3 L=vec3(.35,.45,.2);
  g=vec2(dot(b.rgb+d.rgb-a.rgb-c.rgb,L),dot(c.rgb+d.rgb-a.rgb-b.rgb,L))/(dot(s.rgb,L)*2.+.02); return s;
}
vec3 mirror(vec3 p,vec3 R,vec3 base,float w){        // reflections: look the bounced ray up in the previous frame
  float t=R.z<-.05?(p.z>-.62?(-.62-p.z)/R.z:(-1.25-p.z)/R.z):1.7; t=clamp(t,.15,5.); vec3 h=p+R*t; vec4 c=uPVP*vec4(h,1.); vec2 q=c.xy/c.w*.5+.5;
  vec2 e=smoothstep(vec2(0.),vec2(.08),q)*smoothstep(vec2(0.),vec2(.08),1.-q); return mix(base,min(texture2D(uPrev,q).rgb,vec3(6.)),w*e.x*e.y*uRefl);
}`;
export function patch(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform float uTime; ${o.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.sway ? `float sx_=0.;\n#ifdef USE_INSTANCING\nsx_=instanceMatrix[3].x;\n#endif\ntransformed.x+=(sin(uTime*1.7+sx_*.9)+.5*sin(uTime*3.1+sx_*2.3))*${o.sway.toFixed(3)}*position.y*max(position.y,0.);` : ''}${o.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 w_=vec4(transformed,1.); vec3 n_=objectNormal;\n#ifdef USE_INSTANCING\nw_=instanceMatrix*w_; n_=mat3(instanceMatrix)*n_;\n#endif\nvW=(modelMatrix*w_).xyz; vWN=normalize(mat3(modelMatrix)*n_);`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN;\n${LIGHT}\n${o.fpars || ''}`);
    if (o.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${o.color}`);
    if (o.surface) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.surface}`);
    if (o.emit) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emit}`);
    f = f.replace('#include <lights_fragment_begin>', `
      vec3 wN_=inverseTransformDirection(normal,viewMatrix); vec2 lg_; vec4 L_=lightAt(${o.at || 'vW.xy'},lg_); float ao_=${o.ao || '1.'}; L_=mix(L_,vec4(0.,0.,0.,1.),uIcon);
      ${THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=L_.a*mix(1.,ao_,.5);')}
      { IncidentLight b_; b_.visible=true; b_.color=min(L_.rgb,vec3(1.4))*mix(2.6,1.25,metalnessFactor)*ao_; b_.direction=normalize((viewMatrix*vec4(normalize(vec3(lg_*1.5,.62)),0.)).xyz); RE_Direct(b_,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 a_=(uAmb*L_.a+L_.rgb*.55+uFloor)*ao_; iblIrradiance*=a_; radiance*=a_;
        float rw_=1.-smoothstep(.12,.55,material.roughness); if(rw_>.01&&uIcon<.5) radiance=mirror(vW,reflect(normalize(vW-cameraPosition),wN_),radiance,rw_*.85); }`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'rb' + (o.key || '') + (o.sway || '');
  return m;
}
const std = (p, o) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...p }), o);
export const M = {
  matte: std({ roughness: .8, envMapIntensity: .6 }), gloss: std({ roughness: .26, envMapIntensity: 1 }), metal: std({ roughness: .2, metalness: 1, envMapIntensity: 1.35 }),
  glass: std({ roughness: .06, metalness: .15, envMapIntensity: 1.5 }), leaf: std({ roughness: .62, envMapIntensity: .7 }, { sway: .05, key: 'leaf' }), tree: std({ roughness: .66, envMapIntensity: .7 }, { sway: .006, key: 'tree' }),
  jelly: patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .12, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.3, transparent: true, opacity: .84 }), { key: 'jelly', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*(.10+.35*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.))*(L_0);', fpars: '#define L_0 clamp(dot(lm1(vW.xy),vec4(.5)),.12,1.)' }),
  lumi: std({ roughness: .3, envMapIntensity: 1 }, { key: 'lumi', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*(.55+.5*max(normalize(vWN).y,0.));' }), crys: std({ roughness: .08, envMapIntensity: 1.5 }, { key: 'crys', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*.42;' }), nug: std({ roughness: .24, metalness: .7, envMapIntensity: 1.5 }, { key: 'nug', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*.13*(.2+dot(lm1(vW.xy),vec4(.8)));' }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};
// small tiling textures made once: cracked stone and soft grain, each with its slope for bumps
export function makeTextures() {
  const S = 256, wrap = (v, n) => ((v % n) + n) % n, h = (x, y, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const build = (f) => { const a = new Float32Array(S * S * 2), d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const r = f(x / S, y / S); a[(y * S + x) * 2] = r[0]; a[(y * S + x) * 2 + 1] = r[1]; } for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const g = (i, j) => a[(wrap(y + j, S) * S + wrap(x + i, S)) * 2], p = (y * S + x) * 4, k = 9; d[p] = Math.max(0, Math.min(255, 128 - (g(1, 0) - g(-1, 0)) * k * 64)); d[p + 1] = Math.max(0, Math.min(255, 128 - (g(0, 1) - g(0, -1)) * k * 64)); d[p + 2] = g(0, 0) * 255; d[p + 3] = a[(y * S + x) * 2 + 1] * 255; } const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const N = 9, vor = (u, v) => { u *= N; v *= N; const X = Math.floor(u), Y = Math.floor(v); let a = 9, b = 9, id = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const cx = wrap(X + i, N), cy = wrap(Y + j, N), dx = X + i + .15 + .7 * h(cx, cy, 1) - u, dy = Y + j + .15 + .7 * h(cx, cy, 2) - v, q = Math.hypot(dx, dy); if (q < a) { b = a; a = q; id = h(cx, cy, 3); } else if (q < b) b = q; } const e = Math.min(1, (b - a) / .30); return [1 - (1 - e) * (1 - e), id]; };
  const vn = (u, v, n, k) => { u *= n; v *= n; const i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (x, y) => h(wrap(x, n), wrap(y, n), k); return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  U.uRockT.value = build(vor); U.uSoftT.value = build((u, v) => [vn(u, v, 5, 4) * .5 + vn(u, v, 11, 5) * .3 + vn(u, v, 24, 6) * .2, vn(u, v, 48, 7)]);
}
// colours by depth: [band A, band B, highlight] for six zones
const Z = [['#ef8a52', '#d96a3c', '#ffbf85'], ['#c05a6e', '#a24566', '#f09a92'], ['#7a62c4', '#634ea8', '#ab96f2'], ['#2f93a0', '#267b90', '#78dcd2'], ['#a83c7e', '#8a2e70', '#ff92b8']];
U.uZone.value = Z.flat().map(c => new C(c));
