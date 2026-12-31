/** Afinação dos veículos. Unidades SI. Frente = -Z; origem do chassis à altura dos cubos. */
export interface VehicleSpec {
  id: string;
  nome: string;
  descricao: string;
  copilot: boolean;
  mass: number;
  /** Inércia principal: x = arfagem, y = guinada, z = rolamento. */
  inertia: [number, number, number];
  /** Altura do centro de massa relativamente aos cubos. */
  comY: number;
  comZ: number;
  wheelRadius: number;
  wheelWidth: number;
  frontZ: number;
  rearZ: number;
  halfTrack: number;
  suspension: { travel: number; hz: number; bump: number; rebound: number; antiRoll: number };
  engine: {
    /** Curva de binário [rpm, Nm]. */
    torque: [number, number][];
    idle: number;
    redline: number;
    gears: number[];
    reverse: number;
    final: number;
    efficiency: number;
    shiftTime: number;
  };
  /** Limitador (m/s). */
  topSpeed: number;
  dragArea: number;
  /** Desaceleração máxima pedida aos travões (g). */
  brakeG: number;
  steer: { low: number; high: number; rate: number; assist: number };
  /** Parte da tração nas rodas traseiras. */
  rearBias: number;
  /** <1 flutua melhor na areia. */
  sandSink: number;
  gripMul: number;
}

export const ULTIMATE: VehicleSpec = {
  id: 'ultimate',
  nome: 'Ultimate',
  descricao: 'Protótipo 4x4',
  copilot: true,
  mass: 2010,
  inertia: [3300, 3700, 1500],
  comY: 0.2,
  comZ: 0.05,
  wheelRadius: 0.47,
  wheelWidth: 0.32,
  frontZ: -1.5,
  rearZ: 1.5,
  halfTrack: 0.98,
  suspension: { travel: 0.4, hz: 1.3, bump: 0.4, rebound: 0.55, antiRoll: 3500 },
  engine: {
    torque: [[800, 380], [1800, 560], [3000, 660], [4500, 660], [5600, 600], [6300, 500], [6800, 300]],
    idle: 950,
    redline: 6500,
    gears: [3.4, 2.25, 1.65, 1.27, 1.02, 0.84],
    reverse: 3.4,
    final: 5.6,
    efficiency: 0.88,
    shiftTime: 0.13,
  },
  topSpeed: 47.2, // 170 km/h
  dragArea: 1.9,
  brakeG: 1.05,
  steer: { low: 0.6, high: 0.13, rate: 3.6, assist: 0.55 },
  rearBias: 0.55,
  sandSink: 1,
  gripMul: 1,
};

export const VEHICLES: VehicleSpec[] = [ULTIMATE];
