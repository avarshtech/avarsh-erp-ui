import { rowsOfSection } from './sectionConfig';
import { blankRow, recalcRow } from './rowFactory';

/**
 * Copy Trims from Existing Costing — the pure part. Only the two trim sections (C.1 local,
 * C.2 imported) are ever read from the source sheet; every new row is built from a whitelist of
 * fields on a blank row, so a source row's id, consumption, wastage and amount never come
 * along, and the current sheet's own recalculation (recalcRow) derives the amount.
 */
export const TRIM_SECTIONS = ['localTrim', 'importedTrim'];

/** The unit-price field of each trim section: C.1 in the costing currency, C.2 in USD. */
export const PRICE_FIELD = { localTrim: 'cost', importedTrim: 'costUsd' };

export const DUPLICATE_RULES = { SKIP: 'skip', UPDATE: 'update', ADD: 'add' };

// Item identity, variant, UOM snapshot and the unit price. Description / supplier / category /
// currency / remarks are copied too where the row model has them (it has none of them today).
const COPY_FIELDS = [
  'itemId', 'variantId', 'variantCode', 'item', 'code', 'size', 'uom', 'uomId', 'primaryUom', 'primaryUomId',
  'secondaryUomId', 'uomConversionFactor', 'description', 'specification', 'category', 'categoryName',
  'supplier', 'vendorId', 'vendorName', 'currency', 'remarks', 'comments',
];
// Kept from the CURRENT row when a copied row matches it
const OWN_FIELDS = ['consumption', 'wastagePct', 'allowancePct', 'sizes'];

const norm = (v) => String(v ?? '').trim().toLowerCase();
const has = (v) => v !== null && v !== undefined && v !== '';

/** Why the source can not be used, or null: nothing chosen, or the sheet itself. */
export function sourceProblem(source, current) {
  if (!source) return 'Invalid Costing ID: no costing sheet was found for it.';
  const sameId = has(source.id) && has(current?.id) && String(source.id) === String(current.id);
  const sameNo = has(source.costingId) && has(current?.costingId) && norm(source.costingId) === norm(current.costingId);
  if (sameId || sameNo) return 'The source costing is the sheet you are editing. A costing sheet cannot be its own trim source — pick a different one.';
  return null;
}

/** The source's trim rows by section; the source sheet is only read. */
export function pickTrims(source) {
  return Object.fromEntries(TRIM_SECTIONS.map((k) => [k, rowsOfSection(k, source)]));
}

export const countRows = (bySection) => TRIM_SECTIONS.reduce((n, k) => n + (bySection[k]?.length || 0), 0);

/** A fresh current-sheet row from a source row: fields whitelisted, new key, no consumption. */
export function toNewRow(sectionKey, src) {
  const blank = blankRow(sectionKey);
  const fields = {};
  [...COPY_FIELDS, PRICE_FIELD[sectionKey]].forEach((f) => {
    if (f in blank && has(src[f])) fields[f] = src[f];
  });
  return recalcRow(sectionKey, { ...blank, ...fields });
}

export function toNewRows(bySection) {
  return Object.fromEntries(TRIM_SECTIONS.map((k) => [k, (bySection[k] || []).map((r) => toNewRow(k, r))]));
}

/** Same item AND variant (by id); with ids missing on either side, the same item code or name. */
export function sameTrim(a, b) {
  if (has(a.variantId) && has(b.variantId)) {
    return String(a.variantId) === String(b.variantId) && (!has(a.itemId) || !has(b.itemId) || String(a.itemId) === String(b.itemId));
  }
  if (has(a.itemId) && has(b.itemId) && String(a.itemId) !== String(b.itemId)) return false;
  const code = norm(a.code) && norm(a.code) === norm(b.code);
  const name = norm(a.item) && norm(a.item) === norm(b.item);
  return !!(code || name);
}

const findMatch = (rows, row) => rows.find((r) => sameTrim(r, row));

/** Copied rows of one section that match a current row. */
export const duplicatesOf = (sectionKey, current, copied) => copied.filter((c) => findMatch(current, c));

export const countDuplicates = (currentSections, copied) =>
  TRIM_SECTIONS.reduce((n, k) => n + duplicatesOf(k, currentSections[k] || [], copied[k] || []).length, 0);

/** Replace: the copied rows; a match keeps the current row's consumption/wastage/units, takes the source price. */
export function replaceSection(sectionKey, current, copied) {
  return copied.map((c) => {
    const own = findMatch(current, c);
    if (!own) return c;
    const kept = {};
    [...OWN_FIELDS, 'uom', 'uomId', 'primaryUom', 'primaryUomId', 'secondaryUomId', 'uomConversionFactor']
      .forEach((f) => { if (f in own) kept[f] = own[f]; });
    return recalcRow(sectionKey, { ...c, ...kept });
  });
}

/** Append: the current rows plus the copied ones, duplicates handled by `rule`. */
export function appendSection(sectionKey, current, copied, rule = DUPLICATE_RULES.SKIP) {
  const price = PRICE_FIELD[sectionKey];
  let rows = current;
  const additions = [];
  copied.forEach((c) => {
    const own = findMatch(current, c);
    if (!own || rule === DUPLICATE_RULES.ADD) { additions.push(c); return; }
    if (rule === DUPLICATE_RULES.UPDATE) {
      rows = rows.map((r) => (r === own ? recalcRow(sectionKey, { ...r, [price]: c[price] }) : r));
    }
  });
  return [...rows, ...additions];
}

/**
 * The `rows` of one APPLY_ROWS (mode 'replace'): the whole new list of each section the source
 * has trims in; a section the source has none for is left out, so the sheet keeps its own.
 */
export function buildApplyRows({ mode, current, copied, rule }) {
  const out = {};
  TRIM_SECTIONS.forEach((k) => {
    if (!copied[k]?.length) return;
    const cur = current[k] || [];
    if (!cur.length) out[k] = copied[k];
    else out[k] = mode === 'append' ? appendSection(k, cur, copied[k], rule) : replaceSection(k, cur, copied[k]);
  });
  return out;
}
