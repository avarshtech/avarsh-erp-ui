/**
 * One requirement of a job-work PO's context `state` (cppRequirementState / gpoRequirementState),
 * indexed once: its usage cells by cellId and its lines by key. A PO grid looks up every line's
 * cell on each render; with the index that is a Map read instead of two scans per line (U180).
 *
 * The state is the server's answer, replaced by the next fetch and never changed in place, so
 * an index is kept for as long as its requirement object lives (a WeakMap: no clean-up needed).
 * The first entry wins on a repeated key, as `Array.find` did.
 */
const indexes = new WeakMap();

const firstBy = (list, keyOf) => {
  const out = new Map();
  list.forEach((x) => { if (!out.has(keyOf(x))) out.set(keyOf(x), x); });
  return out;
};

export const requirementIndex = (req) => {
  let ix = indexes.get(req);
  if (!ix) {
    ix = { cells: firstBy(req.usage.cells, (c) => c.cellId), lines: firstBy(req.doc.lines, (l) => l.key) };
    indexes.set(req, ix);
  }
  return ix;
};
