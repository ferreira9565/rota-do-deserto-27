/** Afinação dos veículos. Unidades SI. Frente = -Z; origem do chassis à altura dos cubos. */
import type { CarPhys } from '../physics/spec';

export type VehicleId = 'mota' | 'ultimate' | 'stock' | 'challenger' | 'ssv' | 'camiao';

export interface VehicleSpec {
  id: VehicleId;
  nome: string;
  descricao: string;
  /** Marca e modelo inventados. */
  modelo: string;
  /** Lugar para copiloto. */
  copilot: boolean;
  bike?: boolean;
  /** Resistência a pancadas: >1 aguenta mais. */
  tough: number;
  wheelRadius: number;
  wheelWidth: number;
  frontZ: number;
  rearZ: number;
  halfTrack: number;
  /** Casco de colisão: pontas, meia largura, fundo, cintura e teto. */
  body: { front: number; rear: number; half: number; floor: number; waist: number; top: number };
  /** Limitador (m/s). */
  topSpeed: number;
  /** <1 flutua melhor na areia. */
  sandSink: number;
  gripMul: number;
  /** Câmara de perseguição e olhos do piloto. */
  camera: { dist: number; height: number; hood: [number, number, number]; eye: [number, number, number]; /** Olhar para baixo na vista interior (rad). */ down?: number };
  /** Explosões por volta da cambota e grão do motor. */
  sound: { pulses: number; growl: number; bright: number };
  /** Dados do modelo físico (src/physics). Fontes e estimativas em docs/fisica.md. */
  phys: CarPhys;
  /** Tempo face ao Ultimate no mesmo percurso (para os adversários). */
  pace: number;
}

export const ULTIMATE: VehicleSpec = {
  id: 'ultimate', nome: 'Ultimate', modelo: 'Kharif K1', descricao: 'Protótipo 4x4: rápido, estável e com muito curso de suspensão.', copilot: true, tough: 1,
  wheelRadius: 0.47, wheelWidth: 0.32, frontZ: -1.5, rearZ: 1.5, halfTrack: 0.98,
  body: { front: -2.05, rear: 2.0, half: 0.9, floor: -0.05, waist: 0.78, top: 1.28 },
  topSpeed: 47.2, sandSink: 1, gripMul: 1,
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
    id: 'mota', nome: 'Mota', modelo: 'Tamarix 450 R', descricao: 'Leve e ágil, quase não atasca. Sem copiloto, e cada queda custa caro.', copilot: false, bike: true, tough: 1.35,
    wheelRadius: 0.345, wheelWidth: 0.13, frontZ: -0.78, rearZ: 0.74, halfTrack: 0,
    body: { front: -0.62, rear: 0.78, half: 0.2, floor: 0.02, waist: 0.6, top: 1.3 },
    topSpeed: 44.4, sandSink: 0.5, gripMul: 1.05,
    phys: {
      // 137 kg sem gasolina, 35 l, 304/280 mm de curso e 1520 mm entre eixos: ficha pública de uma 450 de rali; navegação e piloto equipado são estimativas
      mass: { dry: 147, crew: 90, spares: 3, fuel: 26 },
      inertia: [44, 30, 20], com: [0.36, 0.0], tank: [0.45, -0.05],
      tyre: { hubMass: 13, inertia: 0.75, stiffness: 120000, damping: 480, relaxX: 0.16, relaxY: 0.18, loadSens: 0.06, grip: 1 },
      suspension: { travel: 0.29, hz: 1.7, bump: 0.36, rebound: 0.52, progressive: 0.8, bypass: 4, antiRollF: 0, antiRollR: 0 },
      // 450 cc: cerca de 60 cv na cambota (estimativa)
      engine: { torque: [[1500, 24], [3000, 34], [5000, 43], [7000, 48], [8500, 47], [9500, 42], [10200, 26]], idle: 1700, redline: 9600, inertia: 0.011, drag: [2.2, 0.0045] },
      gearbox: { gears: [2.55, 1.9, 1.5, 1.24, 1.05, 0.91], reverse: 2.9, final: 8.1, efficiency: 0.9, shiftTime: 0.06, clutch: 130 },
      diff: { front: [0, 0], rear: [0, 0], centre: [0, 0], frontShare: 0 },
      brakes: { torque: 820, frontShare: 0.64, hand: 260 },
      rider: { mass: 90, height: 0.85, side: 0.16, along: 0.16, leg: 950, stance: 0.34, lost: 1.02 },
      steer: { lock: 0.72, rate: 7 },
      dragArea: 0.68, fuelPerMetre: 0.0026,
    },
    camera: { dist: 4.2, height: 1.9, hood: [0, 0.84, -0.86], eye: [0, 1.4, 0.02], down: 0.24 },
    sound: { pulses: 0.5, growl: 3.4, bright: 1.35 }, pace: 1.29 },
  ULTIMATE,
  {
    id: 'stock', nome: 'Stock', modelo: 'Xistral Longo', descricao: 'Todo-o-terreno de série: robusto e previsível, mas pesado e com pouco curso.', copilot: true, tough: 0.92,
    wheelRadius: 0.405, wheelWidth: 0.27, frontZ: -1.365, rearZ: 1.36, halfTrack: 0.79,
    body: { front: -2.2, rear: 2.3, half: 0.87, floor: 0.02, waist: 0.76, top: 1.5 },
    topSpeed: 47.2, sandSink: 1.12, gripMul: 0.97,
    phys: {
      // 2400 kg pedidos (o regulamento remete para a ficha de homologação de cada carro) + tripulação + segunda suplente + depósito
      mass: { dry: 2400, crew: 160, spares: 32, fuel: 90 },
      inertia: [4600, 4900, 1350], com: [0.33, 0.0], tank: [0.02, 0.9],
      tyre: { hubMass: 62, inertia: 4.6, stiffness: 290000, damping: 2600, relaxX: 0.32, relaxY: 0.5, loadSens: 0.14, grip: 1 },
      // curso e molas: estimativa para um carro de série preparado
      suspension: { travel: 0.25, hz: 1.6, bump: 0.44, rebound: 0.66, progressive: 0.6, bypass: 4, antiRollF: 26000, antiRollR: 15000 },
      // turbodiesel com cerca de 300 cv (estimativa)
      engine: { torque: [[700, 300], [1300, 560], [1800, 660], [2900, 660], [3600, 590], [4100, 500], [4500, 330], [4800, 120]], idle: 800, redline: 4400, inertia: 0.34, drag: [48, 0.2] },
      gearbox: { gears: [4.1, 2.55, 1.75, 1.28, 1.0, 0.8], reverse: 3.9, final: 4.35, efficiency: 0.86, shiftTime: 0.2, clutch: 1150 },
      diff: { front: [20, 0.08], rear: [90, 0.35], centre: [140, 0.4], frontShare: 0.45 },
      brakes: { torque: 12400, frontShare: 0.62, hand: 3200 },
      steer: { lock: 0.6, rate: 2.1 },
      dragArea: 2.0, fuelPerMetre: 0.009,
    },
    camera: { dist: 6.8, height: 2.45, hood: [0, 1.18, -0.86], eye: [-0.38, 1.13, 0.12] },
    sound: { pulses: 2, growl: 1.6, bright: 0.6 }, pace: 1.12 },
  {
    id: 'challenger', nome: 'Challenger', modelo: 'Nortada T3', descricao: 'Protótipo leve: salta bem, flutua na areia e perde na velocidade de ponta.', copilot: true, tough: 0.95,
    wheelRadius: 0.405, wheelWidth: 0.26, frontZ: -1.4, rearZ: 1.3, halfTrack: 0.915,
    body: { front: -1.85, rear: 1.72, half: 0.74, floor: -0.06, waist: 0.66, top: 1.16 },
    topSpeed: 37.5, sandSink: 0.74, gripMul: 1,
    phys: {
      // mínimo de 920 kg com turbo (apêndice J, art. 286), já com uma suplente + tripulação + segunda suplente + depósito (máximo 130 l)
      mass: { dry: 920, crew: 160, spares: 28, fuel: 80 },
      inertia: [1400, 1500, 560], com: [0.22, 0.1], tank: [0.05, 0.5],
      tyre: { hubMass: 32, inertia: 2.9, stiffness: 170000, damping: 820, relaxX: 0.3, relaxY: 0.45, loadSens: 0.1, grip: 1 },
      suspension: { travel: 0.44, hz: 1.35, bump: 0.32, rebound: 0.46, progressive: 0.6, bypass: 5, antiRollF: 5200, antiRollR: 3000 },
      // cerca de 215 cv (estimativa: pequeno motor turbo com restritor)
      engine: { torque: [[1200, 105], [2600, 175], [4000, 225], [6000, 236], [7000, 214], [7800, 180], [8400, 90]], idle: 1250, redline: 7900, inertia: 0.06, drag: [13, 0.03] },
      gearbox: { gears: [3.1, 2.3, 1.78, 1.42, 1.17, 0.98], reverse: 3.1, final: 7.4, efficiency: 0.88, shiftTime: 0.06, clutch: 430 },
      diff: { front: [30, 0.22], rear: [45, 0.4], centre: [60, 0.3], frontShare: 0.45 },
      brakes: { torque: 5900, frontShare: 0.58, hand: 1700 },
      steer: { lock: 0.58, rate: 3.2 },
      dragArea: 1.55, fuelPerMetre: 0.008,
    },
    camera: { dist: 5.9, height: 2.1, hood: [0, 0.98, -0.8], eye: [-0.3, 1.0, 0.02] },
    sound: { pulses: 1.5, growl: 2.6, bright: 1.15 }, pace: 1.07 },
  {
    id: 'ssv', nome: 'SSV', modelo: 'Alísio Lebre', descricao: 'Ligeiro de cabina aberta: curto, nervoso e divertido, mas frágil e lento em pista.', copilot: true, tough: 0.82,
    wheelRadius: 0.39, wheelWidth: 0.25, frontZ: -1.24, rearZ: 1.16, halfTrack: 0.82,
    body: { front: -1.6, rear: 1.5, half: 0.7, floor: -0.04, waist: 0.6, top: 1.24 },
    topSpeed: 34.7, sandSink: 0.78, gripMul: 0.98,
    phys: {
      // 1000 kg pedidos (o mínimo do regulamento de 2024 é 900 kg com turbo) + tripulação + segunda suplente + depósito
      mass: { dry: 1000, crew: 160, spares: 25, fuel: 65 },
      inertia: [1150, 1280, 560], com: [0.3, 0.1], tank: [0.1, 0.35],
      tyre: { hubMass: 28, inertia: 2.3, stiffness: 150000, damping: 760, relaxX: 0.28, relaxY: 0.42, loadSens: 0.11, grip: 1 },
      suspension: { travel: 0.45, hz: 1.3, bump: 0.3, rebound: 0.44, progressive: 0.6, bypass: 4.5, antiRollF: 4200, antiRollR: 3600 },
      // cerca de 185 cv (estimativa: motor de série com restritor de 27 mm) e variador por correia
      engine: { torque: [[1400, 80], [3000, 140], [4500, 182], [6200, 190], [7300, 176], [8000, 150], [8500, 70]], idle: 1400, redline: 8100, inertia: 0.05, drag: [10, 0.02] },
      gearbox: { bite: [1.5, 2.7], cvt: [3.3, 0.78], gears: [1], reverse: 3, final: 8.4, efficiency: 0.8, shiftTime: 0.05, clutch: 380 },
      diff: { front: [25, 0.15], rear: [60, 0.5], centre: [60, 0.3], frontShare: 0.4 },
      brakes: { torque: 5600, frontShare: 0.58, hand: 1600 },
      steer: { lock: 0.6, rate: 3.6 },
      dragArea: 1.7, fuelPerMetre: 0.0065,
    },
    camera: { dist: 5.4, height: 2.1, hood: [0, 0.98, -0.72], eye: [-0.3, 1.06, 0.08] },
    sound: { pulses: 1.5, growl: 3, bright: 1.3 }, pace: 1.1 },
  {
    id: 'camiao', nome: 'Camião', modelo: 'Penedal P10', descricao: 'Quase dez toneladas em andamento: lento a virar e a parar, mas aguenta quase tudo.', copilot: true, tough: 1.5,
    wheelRadius: 0.625, wheelWidth: 0.38, frontZ: -2.2, rearZ: 2.1, halfTrack: 1.05,
    body: { front: -3.35, rear: 3.25, half: 1.2, floor: 0.12, waist: 1.35, top: 2.5 },
    topSpeed: 37.5, sandSink: 1.02, gripMul: 0.97,
    phys: {
      // mínimo de 8760 kg com motor acima de 10 l (apêndice J, art. 287) + 3 tripulantes e equipamento + 2 suplentes + depósito
      mass: { dry: 8760, crew: 300, spares: 260, fuel: 450 },
      inertia: [33000, 35000, 9800], com: [0.62, -0.25], tank: [0.15, 0.1],
      // eixos rígidos: cada roda leva metade do eixo
      tyre: { hubMass: 520, inertia: 46, stiffness: 1150000, damping: 7500, relaxX: 0.5, relaxY: 0.8, loadSens: 0.12, grip: 1 },
      // curso máximo do regulamento: 300 mm
      suspension: { travel: 0.3, hz: 1.55, bump: 0.36, rebound: 0.52, progressive: 0.8, bypass: 4, antiRollF: 210000, antiRollR: 170000 },
      // cerca de 1000 cv (valor do pedido, estimativa)
      engine: { torque: [[600, 1900], [900, 3300], [1200, 4300], [1700, 4300], [2000, 3550], [2250, 3000], [2450, 1900], [2600, 600]], idle: 650, redline: 2350, inertia: 3.6, drag: [260, 1.1] },
      gearbox: { gears: [5.4, 3.85, 2.85, 2.15, 1.65, 1.28, 1.0, 0.8], reverse: 5.4, final: 4.7, efficiency: 0.88, shiftTime: 0.16, clutch: 7500 },
      diff: { front: [300, 0.25], rear: [600, 0.4], centre: [900, 0.5], frontShare: 0.45 },
      brakes: { torque: 76000, frontShare: 0.58, hand: 24000 },
      steer: { lock: 0.58, rate: 1.5 },
      dragArea: 5, fuelPerMetre: 0.045,
    },
    camera: { dist: 10.4, height: 3.9, hood: [0, 1.95, -3.1], eye: [-0.62, 2.02, -2.0] },
    sound: { pulses: 3, growl: 1.8, bright: 0.45 }, pace: 1.13 },
];
export const vehicleById = (id: string) => VEHICLES.find((v) => v.id === id) ?? ULTIMATE;
