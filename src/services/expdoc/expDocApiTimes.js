/**
 * The server's date-times as the Export Docs screens show them: the web app stamped its own documents
 * "2026-12-02 10:05", and the reports, cards and document set that move to the server (Export Docs
 * Phase 6) keep showing them so. A date ("2026-12-02") and every other value stay as they are.
 */

/** "2026-12-02T10:05:12.345" -> "2026-12-02 10:05"; anything else as it is. */
export const stamp = (v) => {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(v) : null;
  return m ? `${m[1]} ${m[2]}` : v;
};

/** A row with each of its own date-times stamped; nested values untouched. */
export const stampTimes = (row) => {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, stamp(value)]));
};

/** An answer whose lists of rows (its `content`, an alert's rows) each have their date-times stamped. */
export const stampLists = (answer) => {
  if (!answer || typeof answer !== 'object') return answer;
  return Object.fromEntries(Object.entries(answer).map(([key, value]) => [
    key,
    Array.isArray(value) ? value.map(stampTimes) : value,
  ]));
};
