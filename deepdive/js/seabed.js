// The ground you fly over and the surface you look up at.
import * as THREE from 'three';
import { mat, LIB } from './lib.js';
import { ZLEN, LAST, SPAN, centre, height } from './world.js';
export function createSeabed(scene) {
  const nx = 156, z0 = 50, z1 = -(LAST + 1) * ZLEN - 190, nz = Math.round((z0 - z1) / 3), X = new Float32Array((nx + 1) * (nz + 1)), Y = X.slice(), Z = X.slice();
  for (let j = 0; j <= nz; j++) { const z = z0 + (z1 - z0) * j / nz, c = centre(z); for (let i = 0; i <= nx; i++) { const s = i / nx * 2 - 1, k = j * (nx + 1) + i; X[k] = c + SPAN * s * (.62 + .38 * s * s); Z[k] = z; Y[k] = height(X[k], z); } }
  const material = mat({ vertexShader: 'out vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: LIB + /* glsl */`
    in vec3 vP, vN; out vec4 o;
    void main(){
      vec3 n = normalize(vN); float zt = clamp(-vP.z/ZLEN-.06, 0., float(ZONES)-1.001); int k = int(zt); float f = smoothstep(.90,1.,fract(zt));
      vec3 sand = mix(uSand[k],uSand[k+1],f), rock = mix(uRock[k],uRock[k+1],f), life = mix(uLife[k],uLife[k+1],f); float z2 = clamp(-vP.z/ZLEN,0.,float(ZONES));
      vec4 a = tri(vP*.021, n), b = tri(vP*.13, n), c = tri(vP*.55, n); float steep = smoothstep(.86,.62, n.y+(a.g-.5)*.35);
      vec2 q = vP.xz+18.*vec2(a.r,a.g); float rip = sin(dot(q,vec2(.9,1.7))+3.*b.g)*.5+.5; float abyss = smoothstep(3.95,4.2,z2)*(1.-smoothstep(4.95,5.08,z2)), ice = smoothstep(4.97,5.15,z2)*(1.-smoothstep(5.95,6.08,z2)), slime = smoothstep(5.97,6.15,z2)*(1.-smoothstep(6.95,7.08,z2)), star = smoothstep(6.97,7.15,z2), forest = smoothstep(1.95,2.15,z2)*(1.-smoothstep(2.95,3.1,z2));
      float strata = .75+.5*texture(uNoise, vec2(vP.y*.022+a.r*.1, .3)).r;
      vec3 alb = mix(sand*(.72+.35*b.r+.12*rip)*(.8+.4*a.g), rock*(.35+1.1*b.r)*strata*1.5, steep); float h = mix(rip*.10+c.r*.14, b.r*1.5+c.r*.5, steep);
      // weed and crusts where light reaches; living colour on the rock
      float crust = smoothstep(.55,.72, a.g*.7+b.g*.3+b.r*.2)*steep; vec3 paint = mix(vec3(.45,.12,.16), vec3(.16,.30,.12), step(.5,a.r+b.g*.3-.1)); alb = mix(alb, paint*(.4+b.r), crust*sat(1.6-z2)*.75);
      alb = mix(alb, vec3(.06,.13,.07)*(.6+c.r), smoothstep(.60,.75,a.g+b.r*.25)*(1.-steep)*sat(2.-z2)*.8);
      // the forest floor glimmers, the abyss is cracked and hot underneath
      vec3 em = vec3(0.); float cell = b.b; float spots = smoothstep(.80,.95,c.a)*smoothstep(.45,.75,a.g+b.g*.3); em += life*spots*forest*.0;
      float vein = pow(1.-sat(abs(b.g-.47)*9.),3.)*smoothstep(.42,.66,a.g); em += mix(vec3(.15,.55,1.),vec3(1.,.18,.75),smoothstep(.35,.6,a.r))*vein*forest*(.35+.35*sin(uTime*.8+vP.x*.05+vP.z*.07))*1.1;
      vec4 lv = texture(uNoise, vP.xz*.0125+a.rg*.05); float crack = 1.-smoothstep(.0,.10+.07*a.r,lv.b); float heat = crack*(1.-steep*.85)*smoothstep(.40,.60,texture(uNoise,vP.xz*.0031).g)*abyss; alb = mix(alb, vec3(.01), crack*abyss*.8); 
      em += (vec3(2.6,.42,.05)*heat + vec3(3.,1.6,.4)*pow(heat,5.))*(.7+.5*sin(uTime*.7+lv.r*20.))*(.5+.9*c.r);
      // frost that sparkles, slime that breathes, and the lines the star burned into the ground
      em += vec3(.35,.75,1.)*ice*((1.-smoothstep(.0,.07,lv.b))*.40*smoothstep(.45,.6,a.g)+smoothstep(.93,.99,c.a)*(.5+.5*sin(uTime*3.+c.a*900.+vP.x))*.9); alb = mix(alb, alb*1.25+vec3(.03,.06,.09), ice);
      float ooze = smoothstep(.52,.70,a.g+b.r*.2); em += vec3(.16,.60,.07)*slime*ooze*(.10+.16*b.b+.10*sin(uTime*.9+vP.x*.06+vP.z*.05)); alb = mix(alb, vec3(.05,.09,.03), slime*ooze*.6);
      if (star > 0.) { vec2 hx = vec2(1.,1.732), hq = vP.xz/11., ha = mod(hq,hx)-hx*.5, hb = mod(hq-hx*.5,hx)-hx*.5, hg = abs(dot(ha,ha) < dot(hb,hb) ? ha : hb); float edge = smoothstep(.462,.492,max(dot(hg,vec2(.5,.866)),hg.x)); em += mix(vec3(1.,.55,.16),vec3(.55,.30,1.),smoothstep(.4,.6,a.r))*edge*star*(1.-steep)*smoothstep(.46,.60,texture(uNoise,vP.xz*.0043).g)*(.5+.5*sin(uTime*1.2-length(vP.xz-uSub.xz)*.12))*1.2; }
      n = bump(vP, n, h*.55); o = vec4(fogged(lit(vP, n, alb, .06+.12*steep, .5+.5*b.r+.1, em), vP), 1.);
    }` });
  const step = 48; for (let s = 0; s < nz; s += step) {
    const m = Math.min(step, nz - s), P = new Float32Array((nx + 1) * (m + 1) * 3), N = P.slice(), I = []; let o = 0;
    for (let j = s; j <= s + m; j++) for (let i = 0; i <= nx; i++, o += 3) { const k = j * (nx + 1) + i, l = Math.max(0, i - 1) + j * (nx + 1), r = Math.min(nx, i + 1) + j * (nx + 1), u = i + Math.max(0, j - 1) * (nx + 1), d = i + Math.min(nz, j + 1) * (nx + 1); P[o] = X[k]; P[o + 1] = Y[k]; P[o + 2] = Z[k];
      const ax = X[r] - X[l], ay = Y[r] - Y[l], bx = X[u] - X[d], by = Y[u] - Y[d], bz = Z[u] - Z[d]; let x = -ay * bz, y = ax * bz, z = ay * bx - ax * by; const q = Math.hypot(x, y, z); N[o] = x / q; N[o + 1] = y / q; N[o + 2] = z / q; }
    for (let j = 0; j < m; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); material.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, material); mesh.matrixAutoUpdate = false; scene.add(mesh);
  }
  // the surface from below: a bright round window straight up, dark mirror everywhere else
  const top = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, 1, 1).rotateX(Math.PI / 2), mat({ side: THREE.DoubleSide, vertexShader: 'out vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }', fragmentShader: LIB + /* glsl */`
    in vec3 vP; out vec4 o; float w(vec2 p){ return texture(uNoise,p*.012+uTime*.008).r+.5*texture(uNoise,p*.031-uTime*.013).r+.2*texture(uNoise,p*.09+uTime*.02).r; }
    void main(){ vec3 v = normalize(vP-uCam); float e = .8, d = length(vP-uCam); vec2 g = vec2(w(vP.xz+vec2(e,0.))-w(vP.xz-vec2(e,0.)), w(vP.xz+vec2(0.,e))-w(vP.xz-vec2(0.,e)))*5.5/(1.+d*.012); vec3 n = normalize(vec3(g.x,-1.,g.y));
      vec3 r = refract(v, n, 1.33); vec3 sky = vec3(.35,.75,1.)*1.5; float open = dot(r,r) > .1 ? 1. : 0.; if (open > .5) sky += vec3(1.,.93,.75)*(pow(max(dot(r,uSunDir),0.),120.)*22.+pow(max(dot(r,uSunDir),0.),9.)*1.6); vec3 m = waterAt(reflect(v,n));
      float fr = open > .5 ? 1.-pow(1.-max(dot(r,vec3(0.,1.,0.)),0.),4.) : 0.; o = vec4(fogged(mix(m, sky, fr*.9), vP),1.); }` }));
  top.frustumCulled = false; scene.add(top);
  const far = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat({ side: THREE.BackSide, depthTest: false, depthWrite: false, vertexShader: 'out vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.); }', fragmentShader: LIB + 'in vec3 vD; out vec4 o; void main(){ o = vec4(waterAt(normalize(vD)), 1.); }' })); far.renderOrder = -10; far.frustumCulled = false; scene.add(far); return { top, material };
}
