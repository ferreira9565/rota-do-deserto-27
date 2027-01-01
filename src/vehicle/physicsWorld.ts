import RAPIER from '@dimforge/rapier3d-compat';
import { STEP } from '../physics/clock';
import { Ruts } from '../physics/ruts';
import { CHUNK, CHUNK_CELLS, heightGrid, type Terrain } from '../world/terrain';

export const FIXED_DT = STEP;

/** Mundo Rapier com colisores do terreno e penedos carregados em volta do veículo. */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  /** Sulcos na areia, partilhados por quem passa. */
  readonly ruts = new Ruts();
  private chunks = new Map<string, RAPIER.Collider[]>();

  static async create(terrain: Terrain): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(terrain);
  }

  private constructor(readonly terrain: Terrain) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_DT;
  }

  /** Garante os blocos em redor; devolve true se criou algum. */
  update(x: number, z: number): boolean {
    const R = 24;
    const ax = Math.floor((x - R) / CHUNK), bx = Math.floor((x + R) / CHUNK);
    const az = Math.floor((z - R) / CHUNK), bz = Math.floor((z + R) / CHUNK);
    let made = false;
    for (let cx = ax; cx <= bx; cx++)
      for (let cz = az; cz <= bz; cz++) {
        const key = `${cx},${cz}`;
        if (!this.chunks.has(key)) {
          this.chunks.set(key, this.build(cx, cz));
          made = true;
        }
      }
    if (made && this.chunks.size > 16) {
      const ccx = x / CHUNK - 0.5, ccz = z / CHUNK - 0.5;
      for (const [key, cols] of this.chunks) {
        const [cx, cz] = key.split(',').map(Number);
        if (Math.max(Math.abs(cx - ccx), Math.abs(cz - ccz)) > 2.2) {
          for (const c of cols) this.world.removeCollider(c, false);
          this.chunks.delete(key);
        }
      }
    }
    return made;
  }

  private build(cx: number, cz: number): RAPIER.Collider[] {
    const n = CHUNK_CELLS, w = n + 3;
    const g = heightGrid(this.terrain, cx * CHUNK, cz * CHUNK, CHUNK, n);
    const h = new Float32Array((n + 1) * (n + 1));
    // matriz por colunas: linhas ao longo de z, colunas ao longo de x
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) h[i * (n + 1) + j] = g[(j + 1) * w + i + 1];
    const ground = RAPIER.ColliderDesc.heightfield(n, n, h, { x: CHUNK, y: 1, z: CHUNK })
      .setTranslation((cx + 0.5) * CHUNK, 0, (cz + 0.5) * CHUNK)
      .setFriction(0.35)
      .setRestitution(0.05);
    const cols = [this.world.createCollider(ground)];
    for (const b of this.terrain.boulders(cx, cz))
      cols.push(
        this.world.createCollider(
          RAPIER.ColliderDesc.ball(b.r * 0.95).setTranslation(b.x, b.y, b.z).setFriction(0.3).setRestitution(0.1),
        ),
      );
    for (const t of this.terrain.trees(cx, cz)) cols.push(this.world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.2).setTranslation(t.x, this.terrain.height(t.x, t.z) + 1.5, t.z)));
    const inside = (p: { x: number; z: number }) => Math.floor(p.x / CHUNK) === cx && Math.floor(p.z / CHUNK) === cz;
    for (const h of this.terrain.houses)
      if (inside(h))
        cols.push(
          this.world.createCollider(
            RAPIER.ColliderDesc.cuboid(h.w / 2, h.h / 2 + 1, h.d / 2)
              .setTranslation(h.x, this.terrain.height(h.x, h.z) + h.h / 2 - 1, h.z)
              .setRotation({ x: 0, y: Math.sin(h.rot / 2), z: 0, w: Math.cos(h.rot / 2) })
              .setFriction(0.3),
          ),
        );
    for (const p of this.terrain.palms)
      if (inside(p)) cols.push(this.world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.22).setTranslation(p.x, this.terrain.height(p.x, p.z) + 1.5, p.z)));
    return cols;
  }

  step() {
    this.world.step();
  }

  dispose() {
    this.world.free();
  }
}
