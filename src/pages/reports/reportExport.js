/** The most rows an export holds: the API's ReportExportService.MAX_EXPORT_ROWS. */
export const MAX_EXPORT_ROWS = 10000;

/** The rows a run or an export asks for: its fields and filters (the order does not change the count). */
export const rowsKey = ({ selectedFieldCodes, filters }) => JSON.stringify([selectedFieldCodes || [], filters || {}]);

/**
 * How many rows an export leaves out, read from the last Generate: its total beyond the cap, when
 * it asked for the same rows as the export. 0 when nothing is left out or the total is not known
 * (no Generate yet, or the fields or filters changed since). The fallback for an API that sends no
 * X-Export-* headers (see exportCutOf).
 */
export const rowsLeftOut = (lastRun, key) => (
  lastRun && lastRun.key === key ? Math.max(0, (Number(lastRun.total) || 0) - MAX_EXPORT_ROWS) : 0
);

/**
 * The warning shown instead of "export downloaded" when the file stops at the cap. Without a known
 * total it says only that more rows matched.
 */
export const cappedExportText = (total, cap = MAX_EXPORT_ROWS) => {
  const n = (v) => Number(v).toLocaleString('en-IN');
  if (total === null || total === undefined) {
    return `Only the first ${n(cap)} rows were exported; more rows matched. Narrow the filters to export the rest.`;
  }
  return `Only the first ${n(cap)} of ${n(total)} rows were exported. Narrow the filters to export the rest.`;
};

/** A response header from axios's AxiosHeaders or a plain object (whose names are lower case). */
const headerOf = (headers, name) => {
  if (!headers) return undefined;
  if (typeof headers.get === 'function') return headers.get(name) ?? undefined;
  return headers[name.toLowerCase()] ?? headers[name];
};

const countOf = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * What the API says an export file holds, from its X-Export-Truncated, X-Export-Rows and
 * X-Export-Row-Limit headers: { truncated, rows, rowLimit }. null when the API sends none of them
 * (an API from before they were added), so the caller falls back to the last Generate.
 */
export const exportCutOf = (headers) => {
  const truncated = headerOf(headers, 'X-Export-Truncated');
  if (truncated === undefined || truncated === null || truncated === '') return null;
  return {
    truncated: String(truncated).trim().toLowerCase() === 'true',
    rows: countOf(headerOf(headers, 'X-Export-Rows')),
    rowLimit: countOf(headerOf(headers, 'X-Export-Row-Limit')),
  };
};

/**
 * The warning to show after an export, or null when the file holds every matching row. The API's
 * own word (cut, from exportCutOf) decides when it is there; the last Generate's total, when it asked
 * for the same rows, adds how many matched. Without the API's word the last Generate decides alone.
 */
export const exportWarning = (cut, lastRun, key) => {
  if (cut) {
    if (!cut.truncated) return null;
    const cap = cut.rowLimit ?? cut.rows ?? MAX_EXPORT_ROWS;
    const known = lastRun && lastRun.key === key && Number(lastRun.total) > cap;
    return cappedExportText(known ? Number(lastRun.total) : null, cap);
  }
  return rowsLeftOut(lastRun, key) > 0 ? cappedExportText(lastRun.total) : null;
};
