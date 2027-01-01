import * as THREE from 'three';
import { T, type N } from './tsl';

const now: N = T.uniform(new THREE.Matrix4()), before: N = T.uniform(new THREE.Matrix4());
let fresh = true;

/** Guarda a vista deste fotograma e a do anterior. */
export function trackCamera(cam: THREE.PerspectiveCamera) {
  cam.updateMatrixWorld();
  before.value.copy(now.value);
  now.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  if (fresh) before.value.copy(now.value);
  fresh = false;
}
export const cutCamera = () => (fresh = true);

/** Velocidade no ecrã de um ponto parado no mundo: só a câmara se mexe. */
export const stillVelocity = (p: N): N => {
  const a = T.varying(now.mul(T.vec4(p, 1))), b = T.varying(before.mul(T.vec4(p, 1)));
  return T.vec4(a.xy.div(a.w).sub(b.xy.div(b.w)), 0, 1);
};
/** Para veículos: segue também o movimento do próprio objeto. O terceiro canal marca-os, porque já trazem a oclusão calculada. */
export const movingMrt = () => T.mrt({ velocity: T.vec4(T.velocity, 1, 1) });
/** Para o pó: a velocidade do próprio pó, parado no mundo, e a marca de que já não leva oclusão, na medida em que tapa. */
export const dustMrt = (p: N, alpha: N) => T.mrt({ velocity: T.vec4(stillVelocity(p).xy, 1, alpha) });
