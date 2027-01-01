/** Afinação dos veículos. Unidades SI. Frente = -Z; origem do chassis à altura dos cubos. */
import type { CarPhys } from '../physics/spec';

export type VehicleId = 'mota' | 'ultimate' | 'stock' | 'challenger' | 'ssv' | 'camiao';

export interface VehicleSpec {
  id: VehicleId;
  nome: string;
  descricao: string;
  /** Lugar para copiloto. */
  copilot: boolean;
  bike?: boolean;
  /** Resistência a pancadas: >1 aguenta mais. */
  tough: number;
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
  /** Casco de colisão: pontas, meia largura, fundo, cintura e teto. */
  body: { front: number; rear: number; half: number; floor: number; waist: number; top: number };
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
  /** Câmara de perseguição e olhos do piloto. */
  camera: { dist: number; height: number; hood: [number, number, number]; eye: [number, number, number] };
  /** Explosões por volta da cambota e grão do motor. */
  sound: { pulses: number; growl: number; bright: number };
  /** Modelo físico próprio (src/physics); sem ele, o veículo usa o modelo antigo até à fase 5. */
  phys?: CarPhys;
  /** Tempo face ao Ultimate no mesmo percurso (para os adversários). */
  pace: number;
}

/** Curva de binário típica em torno de um pico. */
const curve = (peak: number, idle: number, redline: number): [number, number][] => [
  [idle, peak * 0.6], [redline * 0.3, peak * 0.88], [redline * 0.48, peak], [redline * 0.7, peak],
  [redline * 0.87, peak * 0.9], [redline * 0.98, peak * 0.74], [redline * 1.05, peak * 0.45],
];

export const ULTIMATE: VehicleSpec = {
  id: 'ultimate', nome: 'Ultimate', descricao: 'Protótipo 4x4: rápido, estável e com muito curso de suspensão.', copilot: true, tough: 1,
  mass: 2010, inertia: [3300, 3700, 1500], comY: 0.42, comZ: 0.05,
  wheelRadius: 0.47, wheelWidth: 0.32, frontZ: -1.5, rearZ: 1.5, halfTrack: 0.98,
  body: { front: -2.05, rear: 2.0, half: 0.9, floor: -0.05, waist: 0.78, top: 1.28 },
  suspension: { travel: 0.4, hz: 1.3, bump: 0.4, rebound: 0.5, antiRoll: 6500 },
  engine: {
    torque: [[800, 380], [1800, 560], [3000, 660], [4500, 660], [5600, 600], [6300, 500], [6800, 300]],
    idle: 950, redline: 6500, gears: [3.4, 2.25, 1.65, 1.27, 1.02, 0.84], reverse: 3.4, final: 5.6, efficiency: 0.88, shiftTime: 0.13,
  },
  topSpeed: 47.2, dragArea: 1.9, brakeG: 1.05,
  steer: { low: 0.6, high: 0.13, rate: 3.6, assist: 0.55 }, rearBias: 0.55, sandSink: 1, gripMul: 1,
  phys: {
    // 2010 kg de mínimo (regra T1+ de 2026, gasolina; fonte secundária: racemarket.net) + tripulação + duas rodas suplentes + depósito = 2400 kg
    mass: { dry: 2010, crew: 160, spares: 90, fuel: 140 },
    inertia: [3600, 4000, 1500], com: [0.28, 0.02],
    // rodas completas de 910 a 940 mm; massa não suspensa e rigidez são estimativas
    tyre: { hubMass: 58, inertia: 7, stiffness: 300000, damping: 1400, relaxX: 0.35, relaxY: 0.55, loadSens: 0.12, grip: 1 },
    // curso máximo do regulamento: 350 mm
    suspension: { travel: 0.35, hz: 1.5, bump: 0.32, rebound: 0.46, progressive: 0.6, bypass: 5, antiRollF: 14000, antiRollR: 9000 },
    // cerca de 360 cv (valor do pedido; não confirmado em fonte)
    engine: { torque: [[800, 300], [1800, 450], [3000, 555], [4200, 562], [5000, 508], [5600, 452], [6200, 385], [6800, 200]], idle: 950, redline: 6300, inertia: 0.22, drag: [32, 0.13] },
    gearbox: { gears: [3.39, 2.43, 1.86, 1.52, 1.28, 1.08], reverse: 3.4, final: 5.6, efficiency: 0.88, shiftTime: 0.07, clutch: 1000 },
    diff: { front: [60, 0.25], rear: [90, 0.4], centre: [120, 0.35], frontShare: 0.5 },
    brakes: { torque: 13500, frontShare: 0.6, hand: 3800 },
    steer: { lock: 0.56, rate: 2.6 },
    dragArea: 1.9, fuelPerMetre: 0.014,
  },
  camera: { dist: 6.6, height: 2.35, hood: [0, 1.2, -0.95], eye: [-0.36, 1.205, 0.12] },
  sound: { pulses: 3, growl: 2.4, bright: 1 }, pace: 1.06,
};

export const VEHICLES: VehicleSpec[] = [
  {
    id: 'mota', nome: 'Mota', descricao: 'Leve e ágil, quase não atasca. Sem copiloto, e cada queda custa caro.', copilot: false, bike: true, tough: 1.35,
    mass: 245, inertia: [48, 38, 17], comY: 0.1, comZ: 0.02,
    wheelRadius: 0.34, wheelWidth: 0.13, frontZ: -0.74, rearZ: 0.74, halfTrack: 0.16,
    body: { front: -0.72, rear: 0.85, half: 0.2, floor: 0.1, waist: 0.62, top: 1.15 },
    suspension: { travel: 0.4, hz: 1.35, bump: 0.42, rebound: 0.6, antiRoll: 0 },
    engine: { torque: curve(54, 1500, 9000), idle: 1700, redline: 9000, gears: [2.9, 2.15, 1.7, 1.38, 1.14, 0.96], reverse: 2.9, final: 7.4, efficiency: 0.9, shiftTime: 0.08 },
    topSpeed: 43, dragArea: 0.62, brakeG: 0.65,
    steer: { low: 0.55, high: 0.075, rate: 4.6, assist: 0.5 }, rearBias: 1, sandSink: 0.5, gripMul: 1.03,
    camera: { dist: 4.4, height: 2.0, hood: [0, 1.12, -0.35], eye: [0, 1.5, 0.12] },
    sound: { pulses: 0.5, growl: 3.4, bright: 1.35 }, pace: 1.06,
  },
  ULTIMATE,
  {
    id: 'stock', nome: 'Stock', descricao: 'Todo-o-terreno de série: robusto e previsível, mas pesado e pouco potente.', copilot: true, tough: 0.92,
    mass: 2420, inertia: [4300, 4700, 1900], comY: 0.46, comZ: 0,
    wheelRadius: 0.43, wheelWidth: 0.27, frontZ: -1.42, rearZ: 1.42, halfTrack: 0.84,
    body: { front: -2.15, rear: 2.2, half: 0.86, floor: 0, waist: 0.85, top: 1.45 },
    suspension: { travel: 0.31, hz: 1.4, bump: 0.44, rebound: 0.6, antiRoll: 10500 },
    engine: { torque: curve(640, 800, 4600), idle: 800, redline: 4600, gears: [4.1, 2.6, 1.8, 1.35, 1.05, 0.85], reverse: 3.8, final: 4.4, efficiency: 0.86, shiftTime: 0.24 },
    topSpeed: 42, dragArea: 2.3, brakeG: 0.9,
    steer: { low: 0.58, high: 0.12, rate: 2.9, assist: 0.5 }, rearBias: 0.52, sandSink: 1.22, gripMul: 0.95,
    camera: { dist: 6.8, height: 2.5, hood: [0, 1.3, -0.95], eye: [-0.3, 1.24, 0.14] },
    sound: { pulses: 4, growl: 1.6, bright: 0.6 }, pace: 1.05,
  },
  {
    id: 'challenger', nome: 'Challenger', descricao: 'Protótipo leve: salta bem, flutua na areia e perde na velocidade de ponta.', copilot: true, tough: 0.95,
    mass: 1120, inertia: [1500, 1750, 640], comY: 0.32, comZ: 0.12,
    wheelRadius: 0.4, wheelWidth: 0.27, frontZ: -1.4, rearZ: 1.3, halfTrack: 0.92,
    body: { front: -1.85, rear: 1.65, half: 0.72, floor: -0.02, waist: 0.68, top: 1.2 },
    suspension: { travel: 0.46, hz: 1.22, bump: 0.38, rebound: 0.52, antiRoll: 2600 },
    engine: { torque: curve(255, 1100, 7600), idle: 1200, redline: 7600, gears: [3.3, 2.3, 1.7, 1.32, 1.06, 0.88], reverse: 3.3, final: 5.8, efficiency: 0.88, shiftTime: 0.11 },
    topSpeed: 38.9, dragArea: 1.6, brakeG: 1,
    steer: { low: 0.62, high: 0.14, rate: 4.1, assist: 0.55 }, rearBias: 0.58, sandSink: 0.74, gripMul: 1,
    camera: { dist: 5.9, height: 2.2, hood: [0, 1.05, -0.8], eye: [-0.26, 1.16, 0.14] },
    sound: { pulses: 1.5, growl: 2.6, bright: 1.15 }, pace: 1.03,
  },
  {
    id: 'ssv', nome: 'SSV', descricao: 'Ligeiro de cabina aberta: curto, nervoso e divertido, mas frágil e lento em pista.', copilot: true, tough: 0.82,
    mass: 1080, inertia: [1150, 1350, 560], comY: 0.36, comZ: 0.14,
    wheelRadius: 0.37, wheelWidth: 0.26, frontZ: -1.18, rearZ: 1.14, halfTrack: 0.86,
    body: { front: -1.55, rear: 1.45, half: 0.68, floor: 0, waist: 0.62, top: 1.28 },
    suspension: { travel: 0.48, hz: 1.18, bump: 0.36, rebound: 0.5, antiRoll: 2300 },
    engine: { torque: curve(205, 1300, 8200), idle: 1400, redline: 8200, gears: [3.2, 2.2, 1.6, 1.25, 1.02], reverse: 3.2, final: 6.6, efficiency: 0.84, shiftTime: 0.05 },
    topSpeed: 36.1, dragArea: 1.75, brakeG: 0.95,
    steer: { low: 0.62, high: 0.15, rate: 4.6, assist: 0.5 }, rearBias: 0.6, sandSink: 0.78, gripMul: 0.98,
    camera: { dist: 5.4, height: 2.15, hood: [0, 1.1, -0.7], eye: [-0.26, 1.18, 0.14] },
    sound: { pulses: 1.5, growl: 3, bright: 1.3 }, pace: 1.05,
  },
  {
    id: 'camiao', nome: 'Camião', descricao: 'Quase nove toneladas: lento a virar e a parar, mas aguenta quase tudo.', copilot: true, tough: 1.5,
    mass: 8900, inertia: [29000, 31000, 12500], comY: 0.66, comZ: -0.1,
    wheelRadius: 0.68, wheelWidth: 0.42, frontZ: -2.15, rearZ: 2.05, halfTrack: 1.12,
    body: { front: -3.0, rear: 3.2, half: 1.15, floor: 0.1, waist: 1.3, top: 2.75 },
    suspension: { travel: 0.42, hz: 1.22, bump: 0.46, rebound: 0.62, antiRoll: 110000 },
    engine: { torque: curve(3600, 700, 2500), idle: 700, redline: 2500, gears: [6.4, 4.5, 3.3, 2.45, 1.82, 1.36, 1.02, 0.8], reverse: 6, final: 4.9, efficiency: 0.88, shiftTime: 0.2 },
    topSpeed: 38.9, dragArea: 5, brakeG: 0.8,
    steer: { low: 0.52, high: 0.11, rate: 2.1, assist: 0.45 }, rearBias: 0.52, sandSink: 1.12, gripMul: 0.97,
    camera: { dist: 10.4, height: 4.1, hood: [0, 2.3, -3.05], eye: [-0.3, 2.38, -1.75] },
    sound: { pulses: 3, growl: 1.8, bright: 0.45 }, pace: 1.09,
  },
];
export const vehicleById = (id: string) => VEHICLES.find((v) => v.id === id) ?? ULTIMATE;
