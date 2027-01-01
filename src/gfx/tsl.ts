import * as TSL from 'three/tsl';

/* Os tipos do TSL não acompanham expressões compostas; aqui o grafo é construído sem tipos. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type N = any;
export const T = TSL as unknown as Record<string, any>;
