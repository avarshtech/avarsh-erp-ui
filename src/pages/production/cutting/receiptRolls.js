/**
 * The fabric a roll is listed as: what inventory issued it as, up to 500 characters. Receipts saved before the
 * server kept that apart hold only the fabric type.
 */
export const rollFabric = (roll) => roll?.fabricDescription || roll?.fabricType || '—';

/** A roll as a fabric receipt saves it. The description goes in its own field: a fabric type is a short master name. */
export const receiptRoll = (roll, received) => ({
  id: roll.id,
  materialIssueItemId: roll.materialIssueItemId,
  fabricStockId: roll.fabricStockId,
  rollNo: roll.rollNo,
  fabricType: roll.fabricType,
  fabricDescription: roll.fabricDescription,
  color: roll.color,
  shadeLot: roll.shadeLot,
  weight: roll.weight,
  uom: roll.uom,
  received,
});
