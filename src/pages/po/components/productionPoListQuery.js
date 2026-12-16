/**
 * Pure helpers of the three production PO lists (Cutting PO, Work Order, Finishing PO), which page, filter and
 * search on the server (U154).
 */
const DAY = 'YYYY-MM-DD';

/**
 * The list's state as the production PO search's query (/cutting-po, /work-order, /finishing-po): page 0-based,
 * the planning-date range as dateFrom / dateTo; the server sorts newest first. Only the search's own keys are
 * sent, so a list key such as the Finishing list's view mode stays on the screen.
 */
export const productionPoQuery = ({ page, size, search, status, unitType, buyer, process, vendor, dateRange }) => ({
  page: page - 1,
  size,
  search: search || undefined,
  status: status || undefined,
  processingUnitType: unitType || undefined,
  buyer: buyer || undefined,
  process: process || undefined,
  vendorId: vendor ?? undefined,
  dateFrom: dateRange?.[0] ? dateRange[0].format(DAY) : undefined,
  dateTo: dateRange?.[1] ? dateRange[1].format(DAY) : undefined,
});

/**
 * Buyer filter choices: the buyers of the orders production POs are raised against, those of the rows on the
 * page, and the one chosen (a page shows only some rows, so the rows alone would hide buyers), by name.
 */
export const buyerOptions = (orders, rows, selected) => {
  const names = new Set([...(orders || []).map((o) => o?.buyer), ...(rows || []).map((r) => r?.buyer), selected]
    .filter(Boolean));
  return [...names].sort((a, b) => a.localeCompare(b)).map((b) => ({ value: b, label: b }));
};
