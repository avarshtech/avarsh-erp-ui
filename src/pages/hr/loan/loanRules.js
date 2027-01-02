import dayjs from 'dayjs';

// The drawer allows at most this many instalments.
export const MAX_INSTALMENTS = 120;

// Rupees to whole paise, so 1.1 / 0.1 counts as 11 instalments, not 12.
const paise = (value) => Math.round(Number(value) * 100);

const positive = (value) => value !== null && value !== undefined && value !== '' && Number(value) > 0;

/**
 * Instalments needed to repay `amount` at `emi` a month: the last one may be
 * smaller. Null until both are entered.
 */
export const instalmentsFor = (amount, emi) => {
  if (!positive(amount) || !positive(emi)) return null;
  return Math.ceil(paise(amount) / paise(emi));
};

// An EMI above the loan took the whole loan out of one month's salary.
export const emiError = (amount, emi) => {
  if (!positive(amount) || !positive(emi)) return null;
  return paise(emi) > paise(amount) ? 'EMI cannot be more than the loan amount' : null;
};

// Recovery cannot start before the money was lent.
export const startDateError = (loanDate, dueStartDate) => {
  if (!loanDate || !dueStartDate) return null;
  return dayjs(dueStartDate).isBefore(dayjs(loanDate), 'day')
    ? 'EMI start cannot be before the loan date'
    : null;
};

// Instalments must match what the amount and EMI imply, or the count shown on the loan means nothing.
export const instalmentsError = (amount, emi, instalments) => {
  const expected = instalmentsFor(amount, emi);
  if (expected === null || !positive(instalments) || emiError(amount, emi)) return null;
  if (expected > MAX_INSTALMENTS) {
    return `At this EMI the loan takes ${expected} instalments, more than the ${MAX_INSTALMENTS} allowed. Raise the EMI.`;
  }
  return Number(instalments) === expected
    ? null
    : `At this EMI the loan is repaid in ${expected} instalment${expected === 1 ? '' : 's'}`;
};
