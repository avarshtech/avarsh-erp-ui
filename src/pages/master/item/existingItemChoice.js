/**
 * Item Master allows one item per Category + Subcategory + Item Type. When a new item's three already have one,
 * ExistingItemDialog asks what the user meant; these are the rules behind what it offers.
 */

const filled = (value) => value != null && String(value).trim() !== '';

const NEW_ITEM_DETAILS = [['hsnCode', 'HSN Code'], ['defaultAllowance', 'Allowance'], ['description', 'Description']];

/** Labels of the details already typed for the new item, which opening the existing one replaces. */
export const typedDetails = (values = {}) => NEW_ITEM_DETAILS.filter(([field]) => filled(values[field])).map(([, label]) => label);

/**
 * What the user may do with the existing item. `open` is 'edit', 'view' (no update right: the form opens without
 * Update) or null. A variant can be added when the item type has attributes, or the item is already told apart by
 * variant names; an item of a type without attributes and with no variants has no variant section to add to.
 */
export const existingItemChoices = ({ item, attributes = [], canView, canUpdate }) => ({
  open: canUpdate ? 'edit' : (canView ? 'view' : null),
  addVariant: Boolean(canUpdate && (attributes.length > 0 || item?.variants?.length > 0)),
});

const SHOWN = 4;

/** "3 variants: Black, White, Navy", the active ones only, the rest counted. */
export const variantSummary = (item) => {
  const names = (item?.variants || []).filter((v) => v.isActive !== false).map((v) => v.variantName || v.variantCode);
  if (names.length === 0) return 'No active variants';
  const more = names.length > SHOWN ? ` and ${names.length - SHOWN} more` : '';
  return `${names.length} variant${names.length === 1 ? '' : 's'}: ${names.slice(0, SHOWN).join(', ')}${more}`;
};
