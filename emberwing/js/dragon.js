// The living dragon: materials, skeleton, and the springs that make neck, tail and legs follow the body.
import * as THREE from 'three';
import { U, LIB, mat, pass, draw, target } from './lib.js';
import { clamp, smoothstep } from './height.js';
import { unrotate } from './flight.js';
import { sculptDragon, BONES, JAW, HEAD, neckId, tailId, legId } from './sculpt.js';
import { createWings } from './wings.js';

export const HIDES = [
  { name: 'Ember', back: [.030, .008, .007], side: [.23, .022, .012], belly: [.46, .27, .11], skin: [.52, .075, .022], eye: [1, .42, .04], fire: [1, .36, .07] },
  { name: 'Obsidian', back: [.007, .008, .011], side: [.024, .027, .036], belly: [.10, .095, .10], skin: [.17, .040, .11], eye: [.75, .2, 1], fire: [.62, .22, 1] },
  { name: 'Frost', back: [.055, .10, .15], side: [.30, .40, .47], belly: [.66, .69, .68], skin: [.17, .40, .56], eye: [.25, .8, 1], fire: [.16, .48, 1] },
  { name: 'Verdigris', back: [.007, .030, .022], side: [.022, .125, .080], belly: [.44, .36, .15], skin: [.12, .33, .10], eye: [1, .75, .1], fire: [1, .40, .08] }];
/** Rivals wear their own colours, one set per size, so they can be told apart far away. */
export const COATS = [
  [{ back: [.06, .036, .014], side: [.25, .155, .045], belly: [.52, .44, .27], skin: [.40, .22, .06], eye: [.9, .2, .05] }, { back: [.02, .06, .055], side: [.055, .19, .18], belly: [.50, .53, .40], skin: [.12, .32, .28], eye: [1, .6, .1] }],
  [{ back: [.014, .035, .012], side: [.07, .16, .035], belly: [.40, .38, .18], skin: [.30, .36, .06], eye: [1, .7, .1] }, { back: [.035, .012, .035], side: [.105, .045, .080], belly: [.38, .29, .29], skin: [.24, .075, .145], eye: [.5, 1, .3] }],
  [{ back: [.012, .020, .045], side: [.050, .080, .145], belly: [.38, .39, .40], skin: [.12, .17, .30], eye: [1, .8, .2] }, { back: [.045, .022, .012], side: [.20, .085, .035], belly: [.50, .38, .24], skin: [.46, .17, .06], eye: [.4, .9, 1] }],
  [{ back: [.17, .16, .14], side: [.48, .45, .39], belly: [.70, .66, .57], skin: [.42, .15, .12], eye: [1, .15, .05] }, { back: [.006, .005, .006], side: [.022, .014, .015], belly: [.12, .035, .025], skin: [.34, .022, .016], eye: [1, .3, .05] }]];

const SCALES = `precision highp float; in vec2 vUv; out vec4 o; float hh(vec2 p){ p = mod(p, 8.); return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
vec2 H(vec2 p){ vec2 r = vec2(0); for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 c = vec2(floor(p.x)+float(i), floor(p.y)+float(j)); float st = mod(c.y,2.)*.5; vec2 q = p-c-vec2(.5+st,.5); float id = hh(c); q.x *= 1.-.1*id; float tip = q.y+.1; float d = length(vec2(q.x*1.02, tip*.80 + .22*abs(q.x))); float in1 = smoothstep(.60,.555,d); float h = in1*(.34+.55*(q.y+.55) - .75*q.x*q.x + .10*exp(-q.x*q.x*180.)*smoothstep(-.5,.2,q.y)); if (h > r.x) r = vec2(h, id); } return r; }
void main(){ vec2 p = vUv*8.; float e = 8./1024.; vec2 h = H(p); float dx = H(p-vec2(e,0)).x-H(p+vec2(e,0)).x, dy = H(p-vec2(0,e)).x-H(p+vec2(0,e)).x; vec3 n = normalize(vec3(dx,dy,2.*e*2.6)); o = vec4(h.x, n.xy*.5+.5, h.y); }`;

const SHADE = `uniform sampler2D uScale; uniform vec3 uBack, uSide, uBelly, uSkinC, uEye, uFire; uniform float uGlow, uFog, uChar, uHurt; uniform sampler2D uSceneZ; uniform vec2 uRes;
vec3 bump(vec3 N, vec3 P, vec2 uv, vec2 m){ vec3 a = dFdx(P), b = dFdy(P); vec2 s = dFdx(uv), t = dFdy(uv); vec3 q = cross(b,N), r = cross(N,a), T = q*s.x + r*t.x, B = q*s.y + r*t.y; float k = inversesqrt(max(max(dot(T,T),dot(B,B)), 1e-20)); return normalize(N + (T*m.x + B*m.y)*k); }

#ifdef WILD
void hidden(){} /* rivals are part of the landscape picture, so the card sorts them out */
#else
void hidden(){ if (gl_FragCoord.z > texelFetch(uSceneZ, ivec2(gl_FragCoord.xy), 0).r) discard; }
#endif
vec3 scorch(vec3 c, vec2 q){ if (uChar + uHurt < .001) return c; float n = texture(uDet, vec3(q, 1.)).r, k = smoothstep(n-.12, n+.12, uChar*1.2-.05); return mix(c, c*.06, k) + uFlame*(exp(-pow((uChar*1.2-.05-n)*6., 2.))*step(.001,uChar)*7. + k*smoothstep(.56,.72,n)*4. + uHurt*.9*n); }
vec3 light(vec3 c, vec3 N, vec3 Ng, vec3 V, vec3 P, float rough, float f0, float ao){ float sh = mountainShadow(P)*cloudShadow(P); if (dot(Ng,uSunDir) > -.2) sh *= dragonShadow(P+Ng*.035, .0011, gl_FragCoord.xy);
  vec3 sun = uSunCol*sh, col = c/PI*sun*max(dot(N,uSunDir),0.); col += sun*(ggx(N,V,uSunDir,rough*rough,f0)); float nv = sat(dot(N,V)); float F = f0 + (max(.75-rough,f0)-f0)*pow(1.-nv,5.);
  col += c*(ambientAt(N) + uGlim*2.5)*ao; vec3 R = reflect(-V,N); col += skyAt(R, mix(2.,6.,rough))*F*ao*ao*mix(.30,.6,sat(rough))*(.35+.65*lum(c)*4.); col += c*uSunCol*max(uSunDir.y,0.)*vec3(.075,.07,.05)*sat(-N.y*.7+.35)*ao; return col; }`;

const BODY_V = `${LIB} #include <skinning_pars_vertex>
  in vec4 aInfo; in vec2 aMore; out vec3 vP, vN, vR; out vec4 vI; out vec2 vM;
  void main(){ #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    vec3 transformed = position;
    #include <skinning_vertex>
    vec4 w = modelMatrix*vec4(transformed,1.); vP = w.xyz; vN = normalize(mat3(modelMatrix)*objectNormal); vR = position; vI = aInfo; vM = aMore; gl_Position = projectionMatrix*viewMatrix*w; }`.replace(/(\S) #include/g, '$1\n#include').replace('{ #include', '{\n#include');
const BODY_F = `${LIB} ${SHADE} in vec3 vP, vN, vR; in vec4 vI; in vec2 vM; out vec4 o;
void main(){ hidden(); vec3 Ng = normalize(vN), N = Ng, V = normalize(uCam-vP); float kind = vI.z, ao = vI.w, dist = distance(uCam,vP); vec3 col;
  float ang = atan(vR.x, vR.y-vI.y), top = 1.-abs(ang)/PI; vec2 uv = vec2(ang/6.2831853*48., vI.x*8.0)/8.; vec2 side = vec2(vR.y, vR.z)*1.35, flat2 = vec2(vR.x, vR.z)*1.35; vec3 r0 = normalize(vN);
  if (kind < .5) {
    float limb = smoothstep(.15,.6,vM.x); vec2 uL = abs(Ng.x) > .55 ? side : flat2;
    vec4 a = texture(uScale, uv), b = texture(uScale, uL); vec4 s = mix(a, b, limb);
    float head = smoothstep(-5.3,-5.9,vR.z), belly = smoothstep(.36,.24, top + .03*(s.a-.5))*(1.-limb)*(1.-head*.7);
    float big = texture(uDet, vec3(vR.zy*.13+vR.x*.07, 1.)).r;
    /* belly plates: broad bands that overlap towards the tail */
    float bv = vI.x*2.3, bf = fract(bv), plate = smoothstep(0.,.10,bf)*(.55+.45*bf), seam = smoothstep(.0,.07,bf)*smoothstep(1.,.985,bf);
    vec3 dorsal = mix(uBack, uSide, smoothstep(.93,.60, top + .22*(big-.5) + .05*(s.a-.5))); vec3 c = mix(dorsal, uBelly, belly);
    c = mix(c, mix(uSide*.8, uBack, smoothstep(-.4,-1.3,vR.y)), limb); c = mix(c, uBack*1.4, head*smoothstep(.35,.8,big+.2*top)*.6);
    c *= mix(.62 + .75*s.a, .85+.25*big, belly)*(.45+.75*mix(s.r*1.25, seam, belly)); c *= .8+.4*big;
    float lod = 1.-smoothstep(28.,95.,dist); vec2 m = (s.gb-.5)*2.*(1.-belly); N = bump(Ng, vP, mix(uv, uL, limb), m*1.15*lod);
    if (belly > .01) N = bump(N, vP, vec2(0., bv), vec2(0., (smoothstep(.0,.05,bf)-1.)*-1.3 - .22)*belly*lod);
    vec2 w2 = (texture(uDet, vec3(vR.zy*.9, 0.)).gb-.5)*.35*lod; N = normalize(N + vec3(w2, w2.x)*.5);
    float rough = mix(mix(.34,.50,s.a), .46, belly) + .10*(big-.5); col = light(c, N, Ng, V, vP, rough, .05, ao*(.35+.65*mix(min(s.r*1.7,1.),seam,belly)));
    float hot = uGlow*smoothstep(-1.2,-4.8,vR.z)*(belly*.9+.1)*(1.-seam*.75)*(1.-head); col += uFire*hot*14.;
  } else if (kind < 1.5) { float t = vM.y, ring = sin(t*70.)*.5+.5; vec3 c = mix(vec3(.016,.012,.011), vec3(.15,.11,.07), smoothstep(.35,1.,t))*(.75+.3*ring); N = normalize(Ng + (texture(uDet, vec3(vR.zy*2.,0.)).gbr-.5)*.25); col = light(c, N, Ng, V, vP, .33, .05, .85); }
  else if (kind < 2.5) { col = light(mix(vec3(.38,.30,.18), vec3(.70,.64,.50), vM.y), N, Ng, V, vP, .25, .05, .7); }
  else if (kind < 3.5) { vec2 e = vec2(vR.z+6.12, vR.y-.56)/.09; float ir = length(e*vec2(1.,1.)), slit = smoothstep(.10,.18, abs(e.x + e.y*.12)+.10*abs(e.y)); vec3 c = uEye*mix(.9,.18,smoothstep(.1,.9,ir))*slit*(.7+.5*texture(uDet,vec3(atan(e.y,e.x)*.7,ir*.4,0.)).r); c *= smoothstep(1.05,.8,ir); col = c*(lum(uSunCol)*.045 + .5*lum(ambientAt(N)) + .02 + uGlow*4.) + light(vec3(.004), N, Ng, V, vP, .06, .045, 1.); }
  else { col = light(vec3(.20,.035,.03)*ao, N, Ng, V, vP, .28, .05, .55*ao) + uFire*uGlow*22.*smoothstep(-7.,-5.6,vR.z); }
  col += (kind < .5 ? uSide*.5+.02 : vec3(.1))*fireLight(vP,N); o = vec4(mix(scorch(col, vR.zy*.21+vR.x*.13), skyAt(vec3(-V.x,max(-V.y,.05),-V.z),4.), uFog), 0.); }`;

const WING_V = `${LIB} in vec4 aSkin; out vec3 vP, vN; out vec4 vS; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vS = aSkin; gl_Position = projectionMatrix*viewMatrix*w; }`;
const ARM_F = `${LIB} ${SHADE} in vec3 vP, vN; in vec4 vS; out vec4 o;
void main(){ hidden(); vec3 Ng = normalize(vN), V = normalize(uCam-vP); bool fing = vS.z > 1.5; vec2 uv = fing ? vec2(vS.x*8., vS.y*60.)/8. : vec2(vS.x*16., vS.y*22.)/8.; vec4 s = texture(uScale, uv); vec3 N = bump(Ng, vP, uv, (s.gb-.5)*1.6); vec3 c = mix(uSide, uBack, fing ? .35+.4*vS.y : .3)*(.5+.8*s.r)*(.75+.5*s.a); if (vS.z > 5.5) c = mix(vec3(.03), vec3(.2,.155,.1), vS.y);
  vec3 col = light(c, N, Ng, V, vP, .4, .05, .5+.5*s.r) + uSide*fireLight(vP,N); o = vec4(mix(scorch(col, vS.xy*vec2(.3,.8)+vS.z*.3), skyAt(vec3(-V.x,max(-V.y,.05),-V.z),4.), uFog), 0.); }`;
const SKIN_F = `${LIB} ${SHADE} in vec3 vP, vN; in vec4 vS; out vec4 o;
void main(){ hidden(); vec3 V = normalize(uCam-vP), N0 = normalize(vN); float face = dot(N0,V) < 0. ? -1. : 1.; vec3 Ng = N0*face; float u = vS.x, v = vS.y, p = vS.z;
  vec2 q = vec2(u*1.1+p*1.7, v*2.6 + .35*u*(1.-u)); vec4 d1 = texture(uDet, vec3(q*vec2(1.,.42), 0.)), d2 = texture(uDet, vec3(q*2.7, 0.)), d3 = texture(uDet, vec3(q*.5, 1.));
  float vein = smoothstep(.62,.80,d1.r)*.7 + smoothstep(.62,.8,d2.r)*.4; float edge = min(u,1.-u); float rib = 1.-smoothstep(0.,.10,edge); if (p > 3.5) rib = 0.; vein *= smoothstep(0.,.05,v);
  float worn = smoothstep(.93,1.,v + .10*(d2.r-.5)); if (p < 3.5 && v > .999 - .022*smoothstep(.62,.75,d2.r)*smoothstep(0.,.12,edge)) discard;
  float thick = sat(.20 + .60*rib + .45*vein + .35*smoothstep(.25,0.,v) + .25*(d3.r-.5)); vec2 uv = vec2(u*14., v*40.)/8.; vec4 s = texture(uScale, uv);
  vec3 N = bump(Ng, vP, q, ((d1.gb-.5)*1.1 + (d2.gb-.5)*.7)); N = bump(N, vP, uv, (s.gb-.5)*.45);
  vec3 c = mix(uSkinC*.42, uBack*1.6, sat(thick*.75 + .35*worn))*(.75+.5*d3.r); float ao = .7+.3*smoothstep(0.,.3,v);
  float sh = mountainShadow(vP)*cloudShadow(vP)*dragonShadow(vP+uSunDir*.12, .0015, gl_FragCoord.xy); vec3 sun = uSunCol*sh; float nl = dot(N,uSunDir), gl = dot(Ng,uSunDir);
  vec3 col = c/PI*sun*max(nl,0.) + c*(ambientAt(N) + uGlim*2.5)*ao; float nv = sat(dot(N,V)); col += sun*ggx(N,V,uSunDir,.17,.04)*.8 + skyAt(reflect(-V,N),5.)*(.03+.35*pow(1.-nv,5.))*ao;
  /* light through the skin: thin parts glow, veins and bone stay dark */
  vec3 tr = pow(uSkinC, vec3(.35+1.5*thick))*exp(-thick*2.1); float through = max(-gl,0.)*.75 + .25*max(-nl,0.); col += tr*sun*through*(.40 + 1.5*pow(sat(dot(-V,uSunDir)),6.)); col += tr*ambientAt(-N)*.35;
  col += c*fireLight(vP,N) + tr*fireLight(vP,-N)*.4; if (uChar > .01 && texture(uDet, vec3(q*.6+.3,1.)).r < uChar*.52) discard; o = vec4(mix(scorch(col, q*.6), skyAt(vec3(-V.x,max(-V.y,.05),-V.z),4.), uFog), 0.); }`;

/** kit: pass the player's dragon to make a rival that shares its shape and is drawn into the given landscape scene. */
export function createDragon(renderer, kit = null, land = null) {
  const scene = land || new THREE.Scene(), defines = kit ? { WILD: 1 } : {}, root = new THREE.Group(); scene.add(root);
  const sc = kit ? kit.scales : target(1024, 1024, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }); if (!kit) draw(renderer, pass(SCALES), sc);
  const v3 = () => ({ value: new THREE.Vector3() }), own = { uScale: { value: sc.texture }, uBack: v3(), uSide: v3(), uBelly: v3(), uSkinC: v3(), uEye: v3(), uFire: v3(), uGlow: { value: 0 }, uFog: { value: 0 }, uChar: { value: 0 }, uHurt: { value: 0 }, uSceneZ: { value: null }, uRes: { value: new THREE.Vector2() } };
  const g = kit ? kit.shape : new THREE.BufferGeometry(); if (!kit) { const G = sculptDragon(), f = (n, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(G[n], k)); f('position', 3); f('normal', 3); f('skinWeight', 4); f('aInfo', 4); f('aMore', 2); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(G.skinIndex, 4)); g.setIndex(G.index); }
  const bones = BONES.map(b => { const q = new THREE.Bone(); q.name = b.name; const p = b.parent < 0 ? [0, 0, 0] : BONES[b.parent].at; q.position.set(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]); return q; }); BONES.forEach((b, i) => b.parent >= 0 && bones[b.parent].add(bones[i]));
  const body = new THREE.SkinnedMesh(g, mat({ defines, vertexShader: BODY_V, fragmentShader: BODY_F }, own)); body.frustumCulled = false; body.add(bones[0]); root.add(body); body.updateMatrixWorld(true); body.bind(new THREE.Skeleton(bones));
  const wings = createWings(mat({ defines, vertexShader: WING_V, fragmentShader: ARM_F }, own), mat({ defines, vertexShader: WING_V, fragmentShader: SKIN_F, side: THREE.DoubleSide }, own)); root.add(wings.group);

  // --- shadow seen from the sun ---
  const S = kit ? 1 : 2048, sRT = target(S, S, { type: THREE.UnsignedByteType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); sRT.depthTexture = new THREE.DepthTexture(S, S, THREE.FloatType); sRT.depthTexture.minFilter = sRT.depthTexture.magFilter = THREE.NearestFilter;
  const sCam = new THREE.OrthographicCamera(-15, 15, 15, -15, 0, 3000), sMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: '#include <skinning_pars_vertex>\nvoid main(){ vec3 transformed = position;\n#include <skinbase_vertex>\n#include <skinning_vertex>\ngl_Position = projectionMatrix*modelViewMatrix*vec4(transformed,1.); }', fragmentShader: 'out vec4 o; void main(){ o = vec4(1.); }' });
  function shadow() {
    sCam.position.copy(root.position).addScaledVector(U.uSunDir.value, 40); sCam.up.set(0, 1, 0); if (Math.abs(U.uSunDir.value.y) > .98) sCam.up.set(1, 0, 0); sCam.lookAt(root.position); sCam.updateMatrixWorld(); sCam.updateProjectionMatrix(); U.uShadowM.value.multiplyMatrices(sCam.projectionMatrix, sCam.matrixWorldInverse);
    scene.overrideMaterial = sMat; const keep = U.uShadowT.value; U.uShadowT.value = null; renderer.setRenderTarget(sRT); renderer.clear(); renderer.render(scene, sCam); scene.overrideMaterial = null; U.uShadowT.value = keep || sRT.depthTexture;
  }

  // --- secondary motion: every joint is a damped spring dragged by the body's own turning ---
  const spring = n => Array.from({ length: n }, () => ({ x: 0, y: 0, vx: 0, vy: 0 })), tail = spring(tailId.length), neck = spring(neckId.length), legs = spring(4); let gaze = null, jaw = 0, jawT = 0, glow = 0, lastW = [0, 0, 0], roar = 0;
  function step(s, input, dt, skin = true) {
    const aw = s.w.map((v, i) => clamp((v - lastW[i]) / dt, -9, 9)); lastW = s.w.slice(); const load = clamp(s.load - 1, -1.5, 3), beat = Math.cos(s.flapPhase) * s.flapAmp;
    const go = (j, tx, ty, k, c, px, py) => { j.vx += ((tx - j.x) * k - j.vx * c + px) * dt; j.vy += ((ty - j.y) * k - j.vy * c + py) * dt; j.x = clamp(j.x + j.vx * dt, -.55, .55); j.y = clamp(j.y + j.vy * dt, -.55, .55); };
    tail.forEach((j, i) => { const f = (i + 1) / tail.length, up = i ? tail[i - 1] : { x: 0, y: 0, vx: 0, vy: 0 }; go(j, .55 * up.x - .012 * load * (1 - f) + .010 * beat - .008, .55 * up.y + s.w[1] * .10 + .016 * Math.sin(s.time * 1.25 - i * .62), 58 - 30 * f, 5.2, -aw[0] * .35 - up.vx * 1.8 * f - load * .7 * f - s.w[0] * 3, -aw[1] * .45 - up.vy * 1.8 * f + s.w[1] * 2.2); });
    // input.gaze: a direction in the world to turn the head to, as far as the neck allows
    gaze = input.gaze || null; const g = gaze && unrotate(s.q, gaze), look = g ? clamp(Math.atan2(-g[0], -g[2]), -1.05, 1.05) / 4.8 : clamp(-s.bank * .20, -.2, .2), lift = g ? clamp(Math.atan2(g[1], Math.hypot(g[0], g[2])), -.8, .8) / neck.length : 0, dip = -.030 + clamp(s.climb * .06, -.05, .05); neck.forEach((j, i) => go(j, dip * (i < 3 ? -1.5 : 1.35) + lift - s.w[0] * .07 + .010 * beat, look * (.5 + i * .12), 46, 9, -aw[0] * .10 + load * .25, 0));
    legs.forEach((j, i) => go(j, (s.touch ? -.7 * s.touch : 0) + (input.brake ? -.35 : 0) + .02 * Math.sin(s.time * 1.7 + i), 0, 34, 5, -load * .9 - aw[0] * .3, aw[2] * .15)); 
    roar = Math.max(0, roar - dt); jawT = Math.max(input.fire ? .52 : 0, roar > 0 ? .62 : 0, .035 + .02 * Math.sin(s.time * 1.1)); jaw += (jawT - jaw) * (1 - Math.exp(-dt * 11)); glow += ((input.fire ? 1 : 0) - glow) * (1 - Math.exp(-dt * (input.fire ? 7 : 2.2))); if (skin) wings.step(s, dt);
  }
  const mouth = new THREE.Vector3(), aim = new THREE.Vector3(), q1 = new THREE.Vector3(), q0 = new THREE.Quaternion();
  function update(s, origin, fog, sceneZ, k = 1) {
    root.position.set(s.pos[0] * k - origin.x, s.pos[1] * k, s.pos[2] * k - origin.z); root.scale.setScalar(k); root.quaternion.set(...s.q);
    tailId.forEach((b, i) => bones[b].rotation.set(tail[i].x, tail[i].y, 0)); neckId.forEach((b, i) => bones[b].rotation.set(neck[i].x, neck[i].y, neck[i].y * .25)); bones[HEAD].rotation.x += .10 + jaw * .22; bones[JAW].rotation.x = -jaw;
    legId.forEach((l, i) => l.forEach((ids, k) => { const j = legs[i * 2 + k]; bones[ids[0]].rotation.set(j.x * .8, j.y * .4, 0); bones[ids[1]].rotation.x = -j.x * .9; bones[ids[2]].rotation.x = j.x * 1.1; }));
    wings.update(s); root.updateMatrixWorld(true); own.uGlow.value = glow * (.8 + .2 * Math.sin(s.time * 31)); own.uFog.value = fog; own.uSceneZ.value = sceneZ;
    bones[HEAD].getWorldQuaternion(q0); mouth.set(0, -.10, -1.75).applyMatrix4(bones[HEAD].matrixWorld); aim.set(0, -.10, -1).applyQuaternion(q0).normalize();
    if (gaze) { const to = q1.set(...gaze), off = aim.angleTo(to); aim.lerp(to, Math.min(1, .5 / Math.max(off, .01))).normalize(); }      // the breath bends the rest of the way
  }
  let hide = 0; function wear(i) { hide = ((i % HIDES.length) + HIDES.length) % HIDES.length; const h = HIDES[hide]; paint(h); return h; }
  function paint(h) { own.uBack.value.set(...h.back); own.uSide.value.set(...h.side); own.uBelly.value.set(...h.belly); own.uSkinC.value.set(...h.skin); own.uEye.value.set(...h.eye); own.uFire.value.set(...(h.fire || [1, .36, .07])); } wear(0);
  return { scene, root, shape: g, scales: sc, own, paint, step, update, shadow, wear, wings, mouth, aim, roar: () => { roar = 1.7; }, get glow() { return glow; }, get hide() { return HIDES[hide]; }, get hideIndex() { return hide; }, bones, HEAD, verts: g.attributes.position.count, smoothstep };
}
