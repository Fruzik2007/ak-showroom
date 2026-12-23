/** Зоны материалов. Порядок совпадает с blender/lib/core.py; в карте ID хранится номер * 20. */
export const ZONES = ['paint', 'steel', 'wood', 'poly', 'rubber', 'brass', 'barrel', 'mag', 'weld', 'fast', 'glass', 'emit'] as const;
export type Zone = (typeof ZONES)[number];
export const ZONE_COUNT = ZONES.length;

/** Как зона стареет. Номер уходит в шейдер износа. */
export const WEAR_KIND = { metal: 0, wood: 1, plastic: 2, noble: 3, rubber: 4, brass: 5 } as const;
export type WearKind = keyof typeof WEAR_KIND;
