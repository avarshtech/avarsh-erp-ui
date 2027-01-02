/**
 * Which cost sheet prices can be set side by side. A sheet's totals are in its own currency and
 * per its pricing unit (a piece or a dozen), so €3.10 is not "lower" than $3.50, and $42 a dozen
 * is not "higher" than $5 a piece.
 */

// The sheet's defaults, as the API stores them and the screens show them
const unitOf = (pricingUnit) => pricingUnit || 'PIECE';

/** What a price of the sheet is quoted in: its currency and pricing unit. */
export const priceBasis = (currency, pricingUnit) => `${currency || 'INR'}/${unitOf(pricingUnit)}`;

/**
 * The lowest and highest of a row of prices, for marking them, or null when there is nothing to
 * mark: fewer than two numbers, all equal, or numbers quoted on different bases.
 *
 * @param {Array<{ value: *, basis: string }>} entries one per sheet
 * @returns {{ min: number, max: number } | null}
 */
export const comparableExtremes = (entries) => {
  const priced = entries.filter((e) => typeof e.value === 'number' && !Number.isNaN(e.value));
  if (priced.length < 2 || new Set(priced.map((e) => e.basis)).size > 1) return null;
  const values = priced.map((e) => e.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? null : { min, max };
};

/** True when some row of prices was left unmarked only because its sheets are quoted on different bases. */
export const hasMixedBasis = (entries) => {
  const priced = entries.filter((e) => typeof e.value === 'number' && !Number.isNaN(e.value));
  return priced.length >= 2 && new Set(priced.map((e) => e.basis)).size > 1;
};

/**
 * A buyer price trend entry's USD price per piece. The trend reads the price in USD per the
 * sheet's pricing unit; an entry without a pricing unit (an API that does not send it yet) is
 * taken as sent.
 */
export const trendPricePerPiece = (entry) => {
  const usd = Number(entry.finalPriceUsd) || 0;
  return entry.pricingUnit === 'DOZEN' ? usd / 12 : usd;
};

/**
 * Lowest, average and highest USD price across a buyer's cost sheets. `perPiece` says whether
 * every entry carried its pricing unit, so the figures are per piece; otherwise they are the
 * prices as sent, which may mix pieces and dozens.
 */
export const trendStats = (entries) => {
  const prices = entries.map(trendPricePerPiece).filter((p) => p > 0);
  if (!prices.length) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  return { min, max, avg, count: prices.length, perPiece: entries.every((e) => !!e.pricingUnit) };
};
