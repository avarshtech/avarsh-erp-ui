/**
 * Costing History: what changed between two saved versions of a cost sheet. Pure.
 *
 * Snapshot rows carry a database id that changes on every save (the rows are re-created), and
 * no row key, so rows are matched on what they stand for: the material variant (or process,
 * or overhead) and the sizes it applies to, with an occurrence counter for repeats.
 */

const NUMERIC_TYPES = new Set(['currency', 'currency_usd', 'quoteCurrency', 'number', 'percent']);

/** Whether a header or summary field differs between two snapshots. */
const scalarChanged = (field, prev, curr) => {
  if (NUMERIC_TYPES.has(field.type)) return Number(prev || 0) !== Number(curr || 0);
  if (field.type === 'array' || Array.isArray(prev) || Array.isArray(curr)) {
    return JSON.stringify(prev || []) !== JSON.stringify(curr || []);
  }
  return String(prev || '') !== String(curr || '');
};

export const computeScalarDiff = (prevSnap, currSnap, fields) => fields.map((field) => {
  const prev = prevSnap?.[field.key];
  const curr = currSnap?.[field.key];
  return { ...field, prev, curr, changed: scalarChanged(field, prev, curr) };
});

const part = (v) => (v == null ? '' : String(v).trim().toLowerCase());
const material = (r, text) => (r.variantId != null ? `v${r.variantId}` : r.itemId != null ? `i${r.itemId}` : `t${part(text)}`);

/** Each row section of a snapshot: its key, the fields compared and what identifies a row. */
export const ROW_SECTIONS = {
  fabric: {
    snapKey: 'fabricRows',
    compareFields: ['fabricType', 'classification', 'description', 'consumption', 'uomSymbol', 'fabricPrice', 'fabricWidthStd', 'fabricWidthVendor', 'vendorName', 'allowancePct', 'netCost'],
    identity: (r) => `${material(r, r.fabricType)}|${part(r.sizes)}`,
  },
  localTrims: {
    snapKey: 'localTrims',
    compareFields: ['item', 'code', 'size', 'consumption', 'uomSymbol', 'cost', 'price'],
    identity: (r) => `${material(r, r.code || r.item)}|${part(r.size)}|${part(r.sizes)}`,
  },
  importedTrims: {
    snapKey: 'importedTrims',
    compareFields: ['item', 'code', 'size', 'consumption', 'uomSymbol', 'costUsd', 'priceUsd'],
    identity: (r) => `${material(r, r.code || r.item)}|${part(r.size)}|${part(r.sizes)}`,
  },
  manufacturing: {
    snapKey: 'manufacturingRows',
    compareFields: ['process', 'cost', 'comments'],
    identity: (r) => `${r.processId != null ? `p${r.processId}` : `t${part(r.process)}`}|${part(r.sizes)}`,
  },
  overhead: {
    snapKey: 'overheadRows',
    compareFields: ['description', 'cost', 'comments'],
    identity: (r) => `${r.overheadId != null ? `o${r.overheadId}` : `t${part(r.description)}`}|${part(r.sizes)}`,
  },
};

/** Rows keyed by identity; a second row with the same identity gets "#2", and so on. */
const keyed = (rows, identity) => {
  const seen = new Map();
  return (rows || []).map((row) => {
    const id = identity(row);
    const n = (seen.get(id) || 0) + 1;
    seen.set(id, n);
    return { key: n === 1 ? id : `${id}#${n}`, row };
  });
};

const fieldChanged = (pv, cv) => {
  if (typeof pv === 'number' || typeof cv === 'number') return Number(pv || 0) !== Number(cv || 0);
  return String(pv ?? '') !== String(cv ?? '');
};

/**
 * Rows of one section compared: matched rows with the fields that changed, rows added and rows
 * removed. Every returned row carries `key`, its identity in this comparison.
 */
export const computeRowDiff = (prevRows = [], currRows = [], section) => {
  const { identity, compareFields } = section;
  const prev = keyed(prevRows, identity);
  const curr = keyed(currRows, identity);
  const prevByKey = new Map(prev.map((p) => [p.key, p.row]));
  const currKeys = new Set(curr.map((c) => c.key));

  const matched = [];
  const added = [];
  curr.forEach(({ key, row }) => {
    const before = prevByKey.get(key);
    if (!before) { added.push({ ...row, key }); return; }
    const changedFields = compareFields.filter((f) => fieldChanged(before[f], row[f]));
    matched.push({ key, prev: before, curr: row, changedFields });
  });
  const removed = prev.filter((p) => !currKeys.has(p.key)).map(({ key, row }) => ({ ...row, key }));

  const modified = matched.filter((m) => m.changedFields.length > 0).length;
  const changeCount = added.length + removed.length + modified;
  return { matched, added, removed, hasChanges: changeCount > 0, changeCount };
};

/** Every comparison between two snapshots, by section. */
export const diffSnapshots = (prevSnap, currSnap, generalFields, summaryFields) => ({
  general: computeScalarDiff(prevSnap, currSnap, generalFields),
  summary: computeScalarDiff(prevSnap, currSnap, summaryFields),
  ...Object.fromEntries(Object.entries(ROW_SECTIONS).map(([name, section]) => [
    name, computeRowDiff(prevSnap?.[section.snapKey], currSnap?.[section.snapKey], section),
  ])),
});

/** The number a version's badge shows: changed header/summary fields plus changed rows. */
export const countChanges = (prevSnap, currSnap, generalFields, summaryFields) => {
  const d = diffSnapshots(prevSnap, currSnap, generalFields, summaryFields);
  const scalar = [...d.general, ...d.summary].filter((f) => f.changed).length;
  const rows = Object.keys(ROW_SECTIONS).reduce((n, name) => n + d[name].changeCount, 0);
  return scalar + rows;
};
