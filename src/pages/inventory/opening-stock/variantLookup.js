import { getItemById } from '../../../services/master/itemService';

// An item's variants, asked for once per item however many rows carry it.
const variantsByItem = new Map();

/** Keeps the variants an item search already returned, so a row needs no further request. */
export const rememberVariants = (item) => {
  if (item?.id != null && Array.isArray(item.variants)) variantsByItem.set(item.id, Promise.resolve(item.variants));
};

/** The item's variants, from the item search when it gave them, otherwise from the item itself. */
export const variantsOf = (itemId) => {
  if (!variantsByItem.has(itemId)) {
    variantsByItem.set(itemId, getItemById(itemId)
      .then((res) => (res?.data ?? res)?.variants || [])
      .catch(() => { variantsByItem.delete(itemId); return []; }));
  }
  return variantsByItem.get(itemId);
};

/** The variant a freshly picked item's row takes: its only active one, if it has exactly one. */
export const soleVariantId = (item) => {
  const active = (item?.variants || []).filter((v) => v.isActive !== false);
  return active.length === 1 ? active[0].id : null;
};
