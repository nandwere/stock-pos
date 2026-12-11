// src/lib/pack-pricing.ts — bag/pack pricing. Pure, so the shop, the POS and the server all agree to the cent.
//
// A product is priced per `unit` (sellingPrice, e.g. per kg). If it also has a packSize (25) and a packPrice (3000),
// every FULL pack in a line is charged packPrice and only the loose remainder is charged the per-unit price:
//   60 kg of rice -> 2 bags x 3000 + 10 kg x 130 = 7300.
// The bag price only applies while the line is at the product's current per-unit price, so a price the cashier
// overrode (or an old draft's agreed price) is left alone. A bag price that is NOT cheaper than size x unit price is ignored.

export interface PackPricing {
  sellingPrice: number | string;
  packSize?: number | string | null;
  packPrice?: number | string | null;
}

const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

function parts(p: PackPricing) {
  const size = Number(p.packSize);
  const price = Number(p.packPrice);
  const unit = Number(p.sellingPrice);
  return { size, price, unit, ok: size > 0 && price > 0 && unit >= 0 };
}

/** Full packs and loose units in a quantity (bags = 0 when the product has no pack size). */
export function packBreakdown(quantity: number, p: Pick<PackPricing, 'packSize'>) {
  const size = Number(p.packSize);
  if (!(size > 0) || !(quantity > 0)) return { bags: 0, loose: quantity };
  const bags = Math.floor(quantity / size + 1e-9);
  return { bags, loose: r3(quantity - bags * size) };
}

/** How much cheaper the line is than quantity x unitPrice because of the bag price (0 if it doesn't apply). */
export function packSaving(quantity: number, unitPrice: number, p: PackPricing): number {
  const { size, price, unit, ok } = parts(p);
  if (!ok || !(quantity > 0)) return 0;
  if (Math.abs(unitPrice - unit) > 0.0005) return 0;          // overridden / stale price: no bag price
  const { bags } = packBreakdown(quantity, p);
  const perBag = r3(size * unit - price);
  return perBag > 0 ? r3(bags * perBag) : 0;
}

/** Line total after the bag price. */
export function lineTotal(quantity: number, unitPrice: number, p: PackPricing): number {
  return r3(quantity * unitPrice - packSaving(quantity, unitPrice, p));
}

/** The bag price to show: the set bag price (never above size x unit price), else size x unit price. null = no pack. */
export function effectiveBagPrice(p: PackPricing): number | null {
  const { size, price, unit } = parts({ ...p, packPrice: p.packPrice ?? 0 });
  if (!(size > 0) || !(unit >= 0)) return null;
  const byUnit = r3(size * unit);
  return price > 0 ? Math.min(price, byUnit) : byUnit;
}
