/** The most rows an export holds: the API's ReportExportService.MAX_EXPORT_ROWS. */
export const MAX_EXPORT_ROWS = 10000;

/** The rows a run or an export asks for: its fields and filters (the order does not change the count). */
export const rowsKey = ({ selectedFieldCodes, filters }) => JSON.stringify([selectedFieldCodes || [], filters || {}]);

/**
 * How many rows an export leaves out, read from the last Generate: its total beyond the cap, when
 * it asked for the same rows as the export. 0 when nothing is left out or the total is not known
 * (no Generate yet, or the fields or filters changed since) — the API does not say it cut the file.
 */
export const rowsLeftOut = (lastRun, key) => (
  lastRun && lastRun.key === key ? Math.max(0, (Number(lastRun.total) || 0) - MAX_EXPORT_ROWS) : 0
);

/** The warning shown instead of "export downloaded" when the file stops at the cap. */
export const cappedExportText = (total) => {
  const n = (v) => Number(v).toLocaleString('en-IN');
  return `Only the first ${n(MAX_EXPORT_ROWS)} of ${n(total)} rows were exported. Narrow the filters to export the rest.`;
};
