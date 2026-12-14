/**
 * Sample and commercial invoice money, worked in decimal rather than binary floating point.
 *
 *   line amount = quantity × rate, rounded half-up to 2 decimals (BigDecimal HALF_UP)
 *   total       = the sum of the rounded line amounts, so the printed lines add up to it
 *
 * Rates are stored to 4 decimals and quantities to 3. In floating point 1 × 2.675 is
 * 2.67499…, which toFixed(2) prints as 2.67 where the invoice must say 2.68, so the product is
 * taken from the decimal digits themselves.
 */

/** A number or numeric string as integer digits and a decimal scale; null when it is not one. */
const parseDecimal = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).trim();
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!m || (m[2] === '' && !m[3])) return null;
  const fraction = m[3] || '';
  let digits = BigInt(`${m[2] || '0'}${fraction}`);
  let scale = fraction.length - Number(m[4] || 0);
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits: m[1] === '-' ? -digits : digits, scale };
};

/** Integer digits at `scale` decimals, rounded half-up (away from zero) to 2 decimals. */
const toCents = (digits, scale) => {
  if (scale <= 2) return digits * 10n ** BigInt(2 - scale);
  const divisor = 10n ** BigInt(scale - 2);
  const negative = digits < 0n;
  const abs = negative ? -digits : digits;
  let cents = abs / divisor;
  if ((abs % divisor) * 2n >= divisor) cents += 1n;
  return negative ? -cents : cents;
};

/** A line's amount in cents. A blank or non-numeric quantity or rate counts as nothing. */
const lineCents = (quantity, rate) => {
  const q = parseDecimal(quantity);
  const r = parseDecimal(rate);
  if (!q || !r) return 0n;
  return toCents(q.digits * r.digits, q.scale + r.scale);
};

const totalCents = (lines) => (lines || []).reduce((sum, l) => sum + lineCents(l.quantity, l.rate), 0n);

/** Cents as a plain two-decimal string, built from the digits (no float on the way). */
const centsText = (cents) => {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const units = abs / 100n;
  const rest = String(abs % 100n).padStart(2, '0');
  return `${negative ? '-' : ''}${units}.${rest}`;
};

/** quantity × rate rounded half-up to 2 decimals, as a number. */
export const invoiceLineAmount = (quantity, rate) => Number(lineCents(quantity, rate)) / 100;

/** The same amount as printed: two decimals, e.g. "2.68". */
export const formatInvoiceLineAmount = (quantity, rate) => centsText(lineCents(quantity, rate));

/** The invoice total, the sum of the rounded line amounts, as a number. */
export const invoiceTotal = (lines) => Number(totalCents(lines)) / 100;

/** The invoice total as printed: two decimals. */
export const formatInvoiceTotal = (lines) => centsText(totalCents(lines));

/**
 * A rate as entered, at least 2 and at most 4 decimals (the stored scale): 2.5 → "2.50",
 * 2.675 → "2.675". An empty string when it is blank.
 */
export const formatInvoiceRate = (rate) => {
  const r = parseDecimal(rate);
  if (!r) return '';
  // Half-up to the stored 4 decimals, then drop the trailing zeros beyond the second
  const scaled = r.scale <= 4 ? r.digits * 10n ** BigInt(4 - r.scale) : toCents(r.digits, r.scale - 2);
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const fraction = String(abs % 10000n).padStart(4, '0').replace(/0{1,2}$/, '');
  return `${negative ? '-' : ''}${abs / 10000n}.${fraction}`;
};
