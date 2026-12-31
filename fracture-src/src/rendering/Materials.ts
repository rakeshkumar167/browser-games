// Scanned stone and metal, with moss that settles on upper faces and one mist for everything.
import * as THREE from 'three';

export const AIR = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 0.4, -1) }, uSunCol: { value: new THREE.Color(1.0, 0.72, 0.42) }, uMist: { value: new THREE.Color(0.30, 0.42, 0.60) },
  uMistY: { value: -9 }, uMistK: { value: 1 }, uNoise: { value: null as THREE.Texture | null },
};
export const AIR_GLSL = /* glsl */`
uniform vec3 uSun, uSunCol, uMist; uniform float uTime, uMistY, uMistK;
vec3 airAt(vec3 v){ float s = max(dot(v, uSun), 0.); return uMist*(1.+.25*v.y) + uSunCol*(.50*pow(s, 6.) + .25*pow(s, 24.)); }
vec3 inAir(vec3 c, vec3 p){
  vec3 v = p - cameraPosition; float d = length(v); v /= max(d, 1e-3);
  float f = .115, a = exp(clamp(-(cameraPosition.y-uMistY)*f, -20., 3.2)), b = exp(clamp(-(p.y-uMistY)*f, -20., 3.2)), dy = (p.y-cameraPosition.y)*f;
  float low = abs(dy) > .001 ? (a-b)/dy : a, t = exp(-d*uMistK*(.0013 + .0125*low));
  return mix(airAt(v), c, clamp(t, 0., 1.));
}`;

/** Gives a standard material the shared air, and moss where asked. */
export function weather(m: THREE.MeshStandardMaterial, o: { moss?: number; mossMap?: THREE.Texture; glow?: { value: number }; sway?: boolean } = {}): THREE.MeshStandardMaterial {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, AIR); if (o.mossMap) s.uniforms.tMoss = { value: o.mossMap }; if (o.glow) s.uniforms.uGlow = o.glow;
    s.vertexShader = 'varying vec3 vWp, vLp, vLn;\nuniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${o.sway ? `{ vec3 at = vec3(0.);
      #ifdef USE_INSTANCING
        at = instanceMatrix[3].xyz;
      #endif
      float k = position.y*position.y; transformed.x += sin(uTime*1.3 + at.x*1.7 + position.y*2.)*.045*k; transformed.z += cos(uTime*1.1 + at.z*1.9)*.035*k; }` : ''}
      { vec4 w = vec4(transformed, 1.); vec3 n = normal;
      #ifdef USE_INSTANCING
        w = instanceMatrix*w; n = mat3(instanceMatrix)*n;
      #endif
      vLp = w.xyz; vLn = n; vWp = (modelMatrix*w).xyz; }`);
    s.fragmentShader = `varying vec3 vWp, vLp, vLn; uniform sampler2D uNoise;${o.mossMap ? ' uniform sampler2D tMoss;' : ''}${o.glow ? ' uniform float uGlow;' : ''}\n${AIR_GLSL}\n` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${o.moss ? `vec3 mn = normalize(vLn); float mA = texture2D(uNoise, vLp.xz*.041+vLp.y*.013).r, mB = texture2D(uNoise, (vLp.xz+vLp.yy*vec2(.7,1.3))*.19).g;
        float moss = smoothstep(.52, .78, mn.y*.30 + mA*.62 + mB*.34 - ${(0.42 - o.moss).toFixed(3)});
        float damp = smoothstep(.45, .75, mB*.6 + mA*.5); diffuseColor.rgb *= 1. - .30*damp*(1.-max(mn.y,0.));
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tMoss, vLp.xz*.55 + vLp.y*.3).rgb*(.55+.75*mB), moss*.88);` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.moss ? 'roughnessFactor = mix(roughnessFactor, 1., moss);' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.glow ? 'totalEmissiveRadiance *= uGlow*(.75+.25*sin(uTime*4.-dot(vLp,vec3(.8))));' : ''}`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = inAir(gl_FragColor.rgb, vWp);');
  };
  m.customProgramCacheKey = () => `weather${o.moss ?? 0}${!!o.mossMap}${!!o.glow}${!!o.sway}`;
  return m;
}

export interface Materials { paving: THREE.MeshStandardMaterial; stone: THREE.MeshStandardMaterial; slab: THREE.MeshStandardMaterial; cliff: THREE.MeshStandardMaterial; metal: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; gold: (glow: { value: number }) => THREE.MeshStandardMaterial; sky: THREE.Texture; moss: THREE.Texture }

function noiseTexture(): THREE.DataTexture {
  const n = 256, d = new Uint8Array(n * n * 4), rnd = Array.from({ length: 4 }, (_, k) => Array.from({ length: 64 * 64 }, (_, i) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }));
  const at = (k: number, x: number, y: number, f: number) => { const X = Math.floor(x * f), Y = Math.floor(y * f), u = x * f - X, v = y * f - Y, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), g = (a: number, b: number) => rnd[k][(((b % f) + f) % f) * 64 + (((a % f) + f) % f)]; return (g(X, Y) * (1 - s) + g(X + 1, Y) * s) * (1 - t) + (g(X, Y + 1) * (1 - s) + g(X + 1, Y + 1) * s) * t; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 4; k++) { let v = 0, a = 0.5; for (const f of [4, 8, 16, 32, 64]) { v += at(k, x / n, y / n, f) * a; a *= 0.5; } d[(y * n + x) * 4 + k] = Math.min(255, v * 262); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export async function loadMaterials(aniso: number, done: () => void): Promise<Materials> {
  const L = new THREE.TextureLoader(); AIR.uNoise.value = noiseTexture();
  const tex = async (n: string, srgb: boolean) => { const t = await L.loadAsync(`./tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; done(); return t; };
  const set = async (n: string) => { const [map, normalMap, arm] = await Promise.all([tex(`${n}_d`, true), tex(`${n}_n`, false), tex(`${n}_a`, false)]); return { map, normalMap, roughnessMap: arm, aoMap: arm, metalnessMap: arm }; };
  const [stone, slab, cliff, metal, moss, sky] = await Promise.all([set('stone'), set('slab'), set('cliff'), set('metal'), tex('moss_d', true), tex('sky', true)]);
  sky.mapping = THREE.EquirectangularReflectionMapping; sky.wrapT = THREE.ClampToEdgeWrapping;
  const std = (s: typeof stone, o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, vertexColors: true, ...o });
  const n = (k: number) => new THREE.Vector2(k, k);
  return {
    stone: weather(std(stone, { normalScale: n(1.05), color: 0xe0d2b8 }), { moss: 0.1, mossMap: moss }),
    paving: weather(std(slab, { normalScale: n(0.85), color: 0xb9c0c2 }), { moss: 0.06, mossMap: moss }),
    slab: weather(std(slab, { normalScale: n(1), color: 0xd6cdb8 }), { moss: -0.12, mossMap: moss }),
    cliff: weather(std(cliff, { normalScale: n(1.4), color: 0xc4c4be }), { moss: 0.0, mossMap: moss }),
    metal: weather(std(metal, { metalness: 0.85, metalnessMap: null, color: 0xc79a5c, roughness: 0.75 })),
    dark: weather(std(metal, { metalness: 0.7, metalnessMap: null, color: 0x6b5f52, roughness: 0.95 })),
    gold: glow => weather(std(metal, { metalness: 0.9, metalnessMap: null, color: 0xffbf5e, roughness: 0.6, emissive: new THREE.Color(1, 0.55, 0.14) }), { glow }),
    sky, moss,
  };
}
