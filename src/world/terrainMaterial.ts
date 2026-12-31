import * as THREE from 'three';
import { makeRng } from '../core/rng';
import { Noise2 } from '../core/noise';

/** Textura de ruído repetível gerada por código: R fino, G médio, B largo. */
function detailTexture(): THREE.DataTexture {
  const N = 512, data = new Uint8Array(N * N * 4);
  const n = new Noise2(404);
  const tile = (x: number, y: number, f: number, o: number) => {
    // mistura de quatro cópias deslocadas para fechar as margens
    const u = x / N, v = y / N, g = (a: number, b: number) => n.get(a * f + o, b * f + o);
    return (
      g(u, v) * (1 - u) * (1 - v) + g(u - 1, v) * u * (1 - v) + g(u, v - 1) * (1 - u) * v + g(u - 1, v - 1) * u * v
    );
  };
  // seixos: cúpulas espalhadas, com margens que fecham
  const stone = new Float32Array(N * N), rng = makeRng(911);
  for (let k = 0; k < 1300; k++) {
    const r = 1.6 + rng() ** 7 * 9, cx = rng() * N, cy = rng() * N, sq = 0.65 + rng() * 0.35, ang = rng() * 3.14, ca = Math.cos(ang), sa = Math.sin(ang);
    for (let j = -Math.ceil(r); j <= r; j++)
      for (let i = -Math.ceil(r); i <= r; i++) {
        const u = (i * ca + j * sa) / r, v = (j * ca - i * sa) / (r * sq), q = 1 - u * u - v * v;
        if (q <= 0) continue;
        const at = (((cy + j) | 0) + N) % N * N + ((((cx + i) | 0) + N) % N);
        stone[at] = Math.max(stone[at], Math.sqrt(q) * Math.min(1, 0.4 + r / 9));
      }
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const a = tile(x, y, 62, 3.3) + tile(x, y, 31, 8.1) * 0.7;
      const b = tile(x, y, 15, 1.7) + tile(x, y, 30, 5.2) * 0.5;
      const c = tile(x, y, 5, 2.9) + tile(x, y, 11, 6.6) * 0.5;
      data[i] = 128 + a * 105;
      data[i + 1] = 128 + b * 105;
      data[i + 2] = 128 + c * 105;
      data[i + 3] = stone[y * N + x] * 255;
    }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Dados por fotograma: sol, tempo (nuvens) e posição do carro (sombra de contacto). */
export interface GroundUniforms { uSunV: { value: THREE.Vector3 }; uT: { value: number }; uCar: { value: THREE.Vector4 }; uCarSize: { value: THREE.Vector3 }; uCloud: { value: number }; [k: string]: { value: unknown } }

/** Lambert com cor por vértice e pormenor em coordenadas do mundo (grão, pedras, ondulação da areia). */
export function makeTerrainMaterial(shared: GroundUniforms): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tex = detailTexture();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: tex };
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMix;\nvarying vec3 vMix;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix;\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; uniform vec3 uSunV, uCarSize; uniform vec4 uCar; uniform float uT, uCloud;\nfloat gPeb; vec2 gPebN;\nvarying vec3 vMix;\nvarying vec3 vWPos;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float camD = distance(vWPos, cameraPosition);
        float nearF = 1.0 - smoothstep(18.0, 95.0, camD);
        float midF = 1.0 - smoothstep(90.0, 420.0, camD);
        vec4 dT = texture2D(uDetail, vWPos.xz * 0.19);
        vec3 dA = dT.rgb - 0.5;
        float pebF = 1.0 - smoothstep(14.0, 60.0, camD);
        vec3 dB = texture2D(uDetail, vWPos.zx * 0.031 + 0.37).rgb - 0.5;
        float sand = vMix.x, rock = vMix.y, mark = vMix.z;
        float cover = (1.0 - sand) * (1.0 - mark * 0.55) * (0.45 + rock * 0.55);
        gPeb = dT.a * pebF * cover;
        gPebN = vec2(0.0);
        if (gPeb > 0.0 || pebF * cover > 0.02) {
          const float e = 1.0 / 512.0;
          gPebN = vec2(dT.a - texture2D(uDetail, vWPos.xz * 0.19 + vec2(e, 0.0)).a, dT.a - texture2D(uDetail, vWPos.xz * 0.19 + vec2(0.0, e)).a) * pebF * cover;
        }
        float shade = 1.0 + dB.b * 0.42 * (1.0 - sand * 0.65) + dB.g * 0.25 * midF * (1.0 - sand * 0.7);
        shade += dA.r * (0.5 - sand * 0.34) * nearF;
        shade += smoothstep(0.15, 0.6, gPeb) * (0.07 + dA.b * 0.7);
        shade -= smoothstep(0.1, 0.24, -dA.g) * nearF * (1.0 - sand) * 0.3;
        // sombras de nuvens a correr sobre a planície
        float cl = texture2D(uDetail, vWPos.xz * 0.00045 + uT * vec2(0.00055, 0.0003)).b * 0.7 + texture2D(uDetail, vWPos.zx * 0.0011 + uT * 0.0007).g * 0.3;
        shade *= 1.0 - smoothstep(0.52, 0.62, cl) * 0.36 * uCloud;
        // sombra de contacto debaixo do carro
        vec2 cd = vWPos.xz - uCar.xy; cd = vec2(cd.x * uCar.z - cd.y * uCar.w, cd.x * uCar.w + cd.y * uCar.z) / uCarSize.xy;
        shade *= 1.0 - 0.55 * uCarSize.z * (1.0 - smoothstep(0.35, 1.25, length(cd)));
        // grãos de quartzo a brilhar contra a luz
        vec3 vdir = normalize(cameraPosition - vWPos);
        float gl = fract(sin(dot(floor(vWPos.xz * 90.0), vec2(12.9898, 78.233))) * 43758.5);
        diffuseColor.rgb += sand * (1.0 - smoothstep(4.0, 26.0, camD)) * step(0.9965, gl) * pow(max(dot(reflect(-uSunV, vec3(0.0, 1.0, 0.0)), vdir), 0.0), 3.0) * 2.5;
        diffuseColor.rgb *= shade;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          float rip = sin(dot(vWPos.xz, vec2(0.94, 0.34)) * 21.0 + dB.g * 30.0 + dB.b * 26.0);
          float rf = vMix.x * (1.0 - smoothstep(6.0, 48.0, distance(vWPos, cameraPosition)));
          vec3 wn = vec3(0.94, 0.0, 0.34) * rip * 0.17 * rf;
          wn.xz += dA.rg * nearF * (0.4 + vMix.y * 0.45) * (1.0 - vMix.x) + gPebN * 1.0;
          normal = normalize(normal + (viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      );
  };
  return mat;
}
