export type Slot = 'sight' | 'muzzle' | 'underbarrel' | 'laser';
export type StockId = 'stock_wood' | 'stock_shovel' | 'stock_tactical';

export interface AttachmentDef { id: string; slot: Slot; name: string; note: string; /** откуда подлетает, в осях glTF */ from: [number, number, number]; mods: Partial<Record<'damage' | 'rpm' | 'velocity' | 'control' | 'noise' | 'handling', number>> }

export const SLOTS: Slot[] = ['sight', 'muzzle', 'underbarrel', 'laser'];
export const SLOT_SOCKET: Record<Slot, string> = { sight: 'socket_sight', muzzle: 'socket_muzzle', underbarrel: 'socket_underbarrel', laser: 'socket_laser' };
/** Деталь, вместе с которой обвес уезжает на взрыв-схеме. */
export const SLOT_HOST: Record<Slot, string> = { sight: 'rail', muzzle: 'muzzle_default', underbarrel: 'handguard', laser: 'handguard' };

export const ATTACHMENTS: AttachmentDef[] = [
  { id: 'att_sight_holo', slot: 'sight', name: 'Голограф', note: 'Короб из листа, батарейка и барашек', from: [0, 0.22, 0], mods: { handling: -2, control: 1 } },
  { id: 'att_sight_wire', slot: 'sight', name: 'Трубка и проволока', note: 'Водопроводная труба и терпение', from: [0, 0.22, 0], mods: { handling: -1 } },
  { id: 'att_sight_8x', slot: 'sight', name: 'Оптика 8x', note: 'Настоящее восьмикратное увеличение', from: [0, 0.24, 0], mods: { handling: -9, control: 2 } },
  { id: 'att_muzzle_brake', slot: 'muzzle', name: 'Дульный тормоз', note: 'Гасит подброс, но громче', from: [0.26, 0, 0], mods: { control: 14, noise: 8, handling: -2 } },
  { id: 'att_muzzle_supp', slot: 'muzzle', name: 'Глушитель', note: 'Тихий хлопок вместо грома', from: [0.30, 0, 0], mods: { damage: -4, velocity: -40, noise: -52, control: 6, handling: -5 } },
  { id: 'att_muzzle_home', slot: 'muzzle', name: 'Две жестянки', note: 'Хомуты, изолента и надежда', from: [0.30, 0, 0], mods: { damage: -7, velocity: -65, noise: -36, control: 3, handling: -6 } },
  { id: 'att_flashlight', slot: 'underbarrel', name: 'Фонарик', note: 'Светит по-настоящему, с тенями', from: [0, -0.22, 0], mods: { handling: -3 } },
  { id: 'att_laser', slot: 'laser', name: 'Лазер', note: 'Работает с любым прицелом', from: [0, 0, 0.24], mods: { handling: 5 } },
];

export const STOCKS: { id: StockId; name: string; note: string; mods: AttachmentDef['mods'] }[] = [
  { id: 'stock_wood', name: 'Доска', note: 'Вытесан топором, стянут железом', mods: {} },
  { id: 'stock_shovel', name: 'Лопата', note: 'Черенок, полотно и садовый шланг', mods: { control: -8, handling: 7 } },
  { id: 'stock_tactical', name: 'Композит', note: 'Щека, амортизатор, рычаг длины', mods: { control: 9, handling: 3 } },
];
