// Lakes, fjords and sea: one flat sheet at height 0. Reflections are traced through the terrain maps,
// so mountains mirror correctly even when they are off screen.
import * as THREE from 'three';
import { LIB, mat } from './lib.js';

export function createWater(scene) {
  const P = [0, 0, 0], I = [], A = 72, R = 40;
  for (let r = 1; r <= R; r++) for (let a = 0; a < A; a++) { const d = 26000 * Math.pow(r / R, 3); P.push(Math.cos(a / A * 2 * Math.PI) * d, 0, Math.sin(a / A * 2 * Math.PI) * d); }
  for (let a = 0; a < A; a++) { const b = (a + 1) % A; I.push(0, 1 + b, 1 + a); for (let r = 0; r < R - 1; r++) { const q = 1 + r * A; I.push(q + a, q + b, q + a + A, q + b, q + b + A, q + a + A); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const material = mat({
    side: THREE.DoubleSide,
    vertexShader: `${LIB} out vec3 vP; void main(){ vP = vec3(position.x+uCam.x, 0., position.z+uCam.z); gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${LIB} in vec3 vP; out vec4 o;
    vec2 rip(vec2 p, float s, vec2 v){ return (texture(uDet, vec3(p/s + v*uTime/s, 2.)).gb-.5); }
    void main(){
      vec3 p = vP; vec3 toC = uCam-p; float d = length(toC); vec3 V = toC/d;
      float ground = heightAt(p.xz, d).x, depth = max(-ground, 0.);
      if (ground > 1.5) discard;
      vec2 r = rip(p.xz, 256., vec2(5.,2.))*.9 + rip(p.zx, 64., vec2(-2.4,1.7))*1.0 + rip(p.xz, 16., vec2(1.1,1.5))*.9*(1.-smoothstep(80.,500.,d)) + rip(p.zx, 4., vec2(.5,-.7))*.8*(1.-smoothstep(20.,120.,d));
      float gust = texture(uDet, vec3((p.xz+uTime*6.)/2048., 1.)).r; float calm = .10 + .22*smoothstep(.35,.7,gust);
      r *= calm*mix(1., .35, smoothstep(600., 6000., d))*smoothstep(0., 3., depth+.6);
      vec3 N = normalize(vec3(r.x, 1., r.y)); float nv = max(dot(N,V), .02);
      float F = .02 + .98*pow(1.-nv, 5.); F = mix(F, F*.72, smoothstep(.0,.3,calm));
      vec3 R = reflect(-V, N); R.y = abs(R.y)+.004; R = normalize(R);
      float sh = mountainShadow(p+vec3(0,.5,0))*cloudShadow(p); vec3 sun = uSunCol*sh;
      /* reflection: sky, or whatever land the ray meets */
      vec3 refl = deepBlue(skyAt(R, 1.), R) + uGlim*.8;
      float t = 6. + d*.02 + 14.*ign(gl_FragCoord.xy), hit = 0., pt = 0.;
      if (F > .03) for (int i=0;i<13;i++){ vec3 q = p + R*t; if (q.y > 1500.) break; float gh = heightK(q.xz, levelAt(distance(q,uCam)*1.15)).x; if (gh > q.y){ hit = 1.; break; } pt = t; t = t*1.42 + 6.; }
      if (hit > .5){ for (int i=0;i<4;i++){ float m = .5*(pt+t); vec3 q = p+R*m; if (heightK(q.xz, levelAt(distance(q,uCam)*1.15)).x > q.y) t = m; else pt = m; }
        vec3 q = p+R*t; float dq = distance(q,uCam); vec4 s = surfAt(q.xz, dq); vec3 n = normalize(vec3(s.x, sqrt(max(1.-dot(s.xy,s.xy),.001)), s.y));
        vec2 w = q.xz+uOrigin; float cl = climate(w); float f = forestAt(q.xz,q.y,n.y,s.w);
        vec3 c = mix(mix(vec3(.09,.105,.03), vec3(.18,.11,.035), sat(cl)), vec3(.022,.034,.014), f);
        c = mix(c, mix(mix(vec3(.16,.15,.135), vec3(.30,.14,.075), sat(cl)), vec3(.06,.056,.056), sat(-cl)), smoothstep(.17,.36,1.-n.y));
        c = mix(c, vec3(.8,.84,.9), smoothstep(-70.,90.,q.y-snowLine(w)+180.*sat(-cl)-120.*sat(cl))*smoothstep(.5,.74,n.y));
        vec3 lit = c/PI*uSunCol*max(dot(n,uSunDir),0.)*mountainShadow(q)*cloudShadow(q) + c*ambientAt(n)*s.z;
        float T = exp(-t*3.2e-5); refl = mix(skyAt(normalize(vec3(R.x,.03,R.z)),2.), lit, T); }
      /* below the surface: bed seen through coloured water */
      vec3 absorb = vec3(.34,.075,.055); float path = depth/max(nv,.25) + depth;
      vec3 bed = vec3(.22,.20,.15)*(.6+.7*texture(uDet, vec3((p.xz+r*depth*2.)/8.,1.)).r);
      vec3 light = sun*max(uSunDir.y,0.)/PI + skyAt(vec3(0,1,0),6.) + uGlim;
      vec3 body = vec3(.0035,.020,.024)*light*(1.-exp(-depth*.35)) + bed*light*exp(-absorb*path);
      vec3 col = mix(body, refl, F);
      float a = .035 + calm*.10 + .05*smoothstep(500.,8000.,d); col += sun*ggx(N, V, uSunDir, a, .02)*(d < 900. ? dragonShadow(p, .0012, gl_FragCoord.xy) : 1.);
      /* foam at the edge */
      float wash = sin(depth*3.2 - uTime*1.3 + 6.*texture(uDet, vec3(p.xz/64.,1.)).r)*.5+.5, fo = texture(uDet, vec3(p.xz/8.+uTime*.02, 0.)).r;
      float foam = smoothstep(1.6, .1, depth)*smoothstep(.45,.75, fo*.7+wash*.4)*(1.-smoothstep(500.,2500.,d)); col = mix(col, vec3(.75)*light, foam*.7);
      col += body*0. + vec3(.02,.03,.03)*fireLight(p,N)*4.;
      o = vec4(col, 1.); }`,
  });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh); return mesh;
}
