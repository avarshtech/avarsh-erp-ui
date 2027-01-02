import { formatCount, formatInr } from '../../../utils/formatters';

/**
 * The banner over a posted batch. The API sends its totals as decimals with four places
 * ("125000.0000"); they read as the rest of the app writes figures: grouped, the quantity with the
 * decimals it carries (up to three), the value in rupees to the paisa (U254).
 */
const postedBatchSummary = (batch) => `This batch has been posted to stock. ${formatCount(batch?.totalRows)} row(s), `
  + `total qty ${formatCount(batch?.totalQuantity)}, total value ${formatInr(batch?.totalValue)}.`;

export default postedBatchSummary;
