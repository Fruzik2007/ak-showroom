/** Пресеты камеры. theta: азимут (0 = правый борт, дуло справа), phi: возвышение, w/h: сколько метров должно поместиться в кадр. */
export interface CameraPreset { theta: number; phi: number; target: [number, number, number]; w: number; h: number }
export type ViewId = 'overview' | 'bolt' | 'sight' | 'magazine' | 'muzzle';

export const VIEWS: Record<ViewId, CameraPreset> = {
  overview: { theta: 0.40, phi: 0.16, target: [0.0, -0.075, 0], w: 1.0, h: 0.42 },
  bolt: { theta: 0.34, phi: 0.34, target: [-0.02, 0.0, 0.01], w: 0.30, h: 0.15 },
  sight: { theta: -0.62, phi: 0.36, target: [-0.03, 0.045, 0], w: 0.34, h: 0.16 },
  magazine: { theta: 0.30, phi: 0.02, target: [-0.01, -0.115, 0], w: 0.34, h: 0.24 },
  muzzle: { theta: 0.92, phi: 0.18, target: [0.41, 0.012, 0], w: 0.26, h: 0.13 },
};
export const EXPLODED: CameraPreset = { theta: 0.30, phi: 0.16, target: [0.06, 0.10, 0], w: 1.56, h: 0.66 };
export const XRAY: CameraPreset = { theta: 0.24, phi: 0.14, target: [0.0, -0.065, 0], w: 0.98, h: 0.38 };
export const FIRE: CameraPreset = { theta: -0.40, phi: 0.17, target: [0.33, -0.05, 0], w: 1.72, h: 0.5 };

/** На узком экране мишень не помещается: в кадре винтовка целиком и вспышка. */
export const FIRE_NARROW: CameraPreset = { theta: -0.40, phi: 0.17, target: [0.10, -0.05, 0], w: 1.22, h: 0.5 };

/** Длина винтовки без насадки и с деревянным прикладом, метры сцены: под неё подобраны ракурсы. */
export const BASE_SPAN = 0.92;

export const CAM = { fov: 26, near: 0.03, far: 60, minRadius: 0.24, maxRadius: 4.2, minPhi: -0.10, maxPhi: 1.35, idleDelay: 8, idleSpeed: 0.10, clearance: 0.10 };
