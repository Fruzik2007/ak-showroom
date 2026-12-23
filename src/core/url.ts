/** Состояние витрины в адресе после #: ссылкой можно поделиться, сервер его не видит. */
import { ATTACHMENTS, SLOTS, STOCKS, type Slot, type StockId } from '../config/attachments';
import { DEFAULT_SKIN, SKINS } from '../config/skins';
import { decodeCustom, encodeCustom, type CustomState } from '../skins/custom';

export interface ShareState { skin: string; custom: CustomState | null; wear: number; slots: Record<Slot, string | null>; stock: StockId }

export function readUrl(): ShareState {
  const p = new URLSearchParams(location.hash.slice(1));
  const custom = p.has('custom') ? decodeCustom(p.get('custom')!) : null;
  const id = p.get('skin') ?? DEFAULT_SKIN;
  const slots = Object.fromEntries(SLOTS.map((s) => [s, ATTACHMENTS.find((a) => a.slot === s && a.id === `att_${p.get(s)}`)?.id ?? null])) as Record<Slot, string | null>;
  const wear = Number(p.get('wear') ?? 0);
  return {
    skin: custom && id === 'custom' ? 'custom' : SKINS.some((s) => s.id === id) ? id : DEFAULT_SKIN,
    custom, wear: Number.isFinite(wear) ? Math.min(1, Math.max(0, wear / 100)) : 0, slots,
    stock: STOCKS.find((s) => s.id === `stock_${p.get('stock')}`)?.id ?? 'stock_wood',
  };
}

let timer = 0;
export function writeUrl(s: ShareState) {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const p = new URLSearchParams();
    if (s.skin !== DEFAULT_SKIN) p.set('skin', s.skin);
    if (s.skin === 'custom' && s.custom) p.set('custom', encodeCustom(s.custom));
    if (s.wear > 0.004) p.set('wear', String(Math.round(s.wear * 100)));
    for (const k of SLOTS) if (s.slots[k]) p.set(k, s.slots[k]!.replace('att_', ''));
    if (s.stock !== 'stock_wood') p.set('stock', s.stock.replace('stock_', ''));
    const h = p.toString();
    history.replaceState(null, '', h ? `#${h}` : location.pathname + location.search);
  }, 180);
}
