/**
 * A purchase order buys only the variants on the BOMs of the orders it names (API PoBomScope, 2026-12-19).
 * `scope` is GET /purchase-orders/bom-scope made into sets: { variantIds, itemIds, ordersWithoutBom }.
 */

/** The orders a PO names, joined for a message: "ORD/0001, ORD/0002". */
export const orderLabel = (orderNos) => (orderNos || []).filter(Boolean).join(', ');

/** The scope as the screen keeps it: id sets, so a lookup per option is cheap. */
export const toBomScope = (data) => ({
  variantIds: new Set(data?.variantIds || []),
  itemIds: new Set(data?.itemIds || []),
  ordersWithoutBom: data?.ordersWithoutBom || [],
});

/** Is the item on any of the orders' BOMs? Without a scope (not read, or unreadable) every item is offered. */
export const itemOnBom = (item, scope) => !scope || scope.itemIds.has(item?.id);

/**
 * The variants of `variants` (the item's active ones) the PO may buy, and the sentence that refuses the item when
 * there are none. Without a scope every variant is offered: the save is checked by the server either way.
 */
export function variantsOnBom(item, variants, scope, orderNos) {
  if (!scope) return { variants, refusal: null };
  const allowed = variants.filter((v) => scope.variantIds.has(v.id));
  if (allowed.length || !variants.length) return { variants: allowed, refusal: null };
  const orders = orderLabel(orderNos);
  const what = item?.itemCode || item?.itemName || 'This item';
  const noMaterials = !scope.variantIds.size && !scope.itemIds.size;
  return {
    variants: [],
    refusal: noMaterials
      ? `${orders || 'The selected order'} has no BOM materials yet. A purchase order buys only the variants on its`
        + ' orders\' BOMs: add them to the BOM first.'
      : `${what} is not on the BOM of ${orders || 'the selected order'}. A purchase order buys only the variants`
        + ' its orders\' BOMs use: pick one of those, or add this one to the BOM first.',
  };
}
