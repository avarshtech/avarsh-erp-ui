/**
 * Work Order document settings (S8) between the API's shape and the form's. The company settings hold every
 * value; a buyer's hold only what they override, a blank meaning "as the company".
 */

const MAPS = ['fabricAllowanceByRole', 'trimAllowanceByClassification'];
const blank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

const mapToRows = (m) => Object.entries(m || {}).map(([key, pct]) => ({ key, pct }));

const rowsToMap = (rows) => {
  const out = {};
  (rows || []).forEach((r) => {
    if (r && !blank(r.key) && !blank(r.pct)) out[r.key.trim()] = r.pct;
  });
  return out;
};

/** The API's settings as form values: maps become editable rows. */
export const toFormValues = (settings = {}) => {
  const out = { ...settings, ruleSeverities: { ...(settings.ruleSeverities || {}) } };
  MAPS.forEach((k) => { out[k] = mapToRows(settings[k]); });
  return out;
};

/**
 * Form values as the API takes them. A rule left blank is not stored (its default, or the company's, applies).
 * For a buyer every blank field and empty list is sent as null, so the company value carries through.
 */
export const fromFormValues = (values = {}, { buyer = false } = {}) => {
  const out = { ...values };
  MAPS.forEach((k) => {
    const m = rowsToMap(values[k]);
    out[k] = buyer && !Object.keys(m).length ? null : m;
  });
  const rules = {};
  Object.entries(values.ruleSeverities || {}).forEach(([code, sev]) => { if (!blank(sev)) rules[code] = sev; });
  out.ruleSeverities = buyer && !Object.keys(rules).length ? null : rules;
  if (buyer) {
    Object.keys(out).forEach((k) => {
      if (blank(out[k]) || (Array.isArray(out[k]) && !out[k].length)) out[k] = null;
    });
  }
  return out;
};

/** "BUYER:12" scope keys of the stored buyer overrides. */
export const buyerIdsOf = (all = {}) => Object.keys(all)
  .filter((k) => k.startsWith('BUYER:'))
  .map((k) => Number(k.slice('BUYER:'.length)))
  .filter((n) => Number.isInteger(n));
