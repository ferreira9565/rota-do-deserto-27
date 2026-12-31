import * as THREE from 'three';
import { Noise2 } from '../core/noise';

/** Textura de ruído repetível gerada por código: R fino, G médio, B largo. */
function detailTexture(): THREE.DataTexture {
  const N = 256, data = new Uint8Array(N * N * 4);
  const n = new Noise2(404);
  const tile = (x: number, y: number, f: number, o: number) => {
    // mistura de quatro cópias deslocadas para fechar as margens
    const u = x / N, v = y / N, g = (a: number, b: number) => n.get(a * f + o, b * f + o);
    return (
      g(u, v) * (1 - u) * (1 - v) + g(u - 1, v) * u * (1 - v) + g(u, v - 1) * (1 - u) * v + g(u - 1, v - 1) * u * v
    );
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const a = tile(x, y, 62, 3.3) + tile(x, y, 31, 8.1) * 0.7;
      const b = tile(x, y, 15, 1.7) + tile(x, y, 30, 5.2) * 0.5;
      const c = tile(x, y, 5, 2.9) + tile(x, y, 11, 6.6) * 0.5;
      data[i] = 128 + a * 105;
      data[i + 1] = 128 + b * 105;
      data[i + 2] = 128 + c * 105;
      data[i + 3] = 255;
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

/** Lambert com cor por vértice e pormenor em coordenadas do mundo (grão, pedras, ondulação da areia). */
export function makeTerrainMaterial(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tex = detailTexture();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMix;\nvarying vec3 vMix;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix;\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nvarying vec3 vMix;\nvarying vec3 vWPos;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float camD = distance(vWPos, cameraPosition);
        float nearF = 1.0 - smoothstep(18.0, 95.0, camD);
        float midF = 1.0 - smoothstep(90.0, 420.0, camD);
        vec3 dA = texture2D(uDetail, vWPos.xz * 0.19).rgb - 0.5;
        vec3 dB = texture2D(uDetail, vWPos.zx * 0.031 + 0.37).rgb - 0.5;
        float sand = vMix.x, rock = vMix.y, mark = vMix.z;
        float stones = smoothstep(0.1, 0.2, dA.g + dA.r * 0.35) * (1.0 - sand);
        float shade = 1.0 + dB.b * 0.42 * (1.0 - sand * 0.65) + dB.g * 0.25 * midF * (1.0 - sand * 0.7);
        shade += dA.r * (0.62 - sand * 0.42) * nearF;
        shade += stones * nearF * (0.22 + rock * 0.2) * (1.0 - mark * 0.75);
        shade -= smoothstep(0.1, 0.24, -dA.g) * nearF * (1.0 - sand) * 0.3;
        diffuseColor.rgb *= shade;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          float rip = sin(dot(vWPos.xz, vec2(0.94, 0.34)) * 21.0 + dB.g * 30.0 + dB.b * 26.0);
          float rf = vMix.x * (1.0 - smoothstep(6.0, 48.0, distance(vWPos, cameraPosition)));
          vec3 wn = vec3(0.94, 0.0, 0.34) * rip * 0.17 * rf;
          wn.xz += dA.rg * nearF * (0.45 + vMix.y * 0.5) * (1.0 - vMix.x);
          normal = normalize(normal + (viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      );
  };
  return mat;
}
