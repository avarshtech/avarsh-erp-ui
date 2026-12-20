/**
 * Centralized input restriction helpers for Ant Design InputNumber fields.
 * Prevents typing of letters, special characters, and other non-numeric input.
 */

const NAVIGATION_KEYS = [
  'Backspace', 'Delete', 'Tab',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Home', 'End', 'Enter',
];

/**
 * onKeyDown handler for InputNumber that blocks non-numeric characters.
 * @param {KeyboardEvent} e
 * @param {{ allowDecimal?: boolean, allowNegative?: boolean }} [options]
 */
export function numericKeyDown(e, options = {}) {
  const { allowDecimal = true, allowNegative = false } = options;

  // Allow Ctrl/Cmd combos (copy, paste, cut, select all, undo)
  if (e.ctrlKey || e.metaKey) return;

  // Allow navigation keys
  if (NAVIGATION_KEYS.includes(e.key)) return;

  // Allow digits 0-9
  if (/^[0-9]$/.test(e.key)) return;

  // Allow decimal point
  if (e.key === '.' && allowDecimal) return;

  // Allow minus sign
  if (e.key === '-' && allowNegative) return;

  // Block everything else
  e.preventDefault();
}

/**
 * Parser function for InputNumber that strips non-numeric characters from pasted/entered text.
 * @param {string} value
 * @param {{ allowDecimal?: boolean, allowNegative?: boolean }} [options]
 * @returns {string}
 */
export function numericParser(value, options = {}) {
  const { allowDecimal = true, allowNegative = false } = options;

  if (value == null) return '';
  let str = String(value);

  // Strip commas (pasted formatted numbers like 1,000.50)
  str = str.replace(/,/g, '');

  if (allowDecimal) {
    // Keep digits and first decimal point only
    str = str.replace(/[^0-9.]/g, '');
    const parts = str.split('.');
    if (parts.length > 2) {
      str = parts[0] + '.' + parts.slice(1).join('');
    }
  } else {
    // Keep digits only
    str = str.replace(/[^0-9]/g, '');
  }

  if (allowNegative && String(value).startsWith('-')) {
    str = '-' + str;
  }

  return str;
}

/** Pre-built props for decimal InputNumber fields (most common) */
export const numericInputProps = {
  onKeyDown: (e) => numericKeyDown(e),
  parser: (v) => numericParser(v),
  inputMode: 'decimal',
};

/** Pre-built props for decimal InputNumber fields that may go negative (a costing's Profit %) */
export const signedNumericInputProps = {
  onKeyDown: (e) => numericKeyDown(e, { allowNegative: true }),
  parser: (v) => numericParser(v, { allowNegative: true }),
  inputMode: 'decimal',
};

/** Pre-built props for integer-only InputNumber fields */
export const integerInputProps = {
  onKeyDown: (e) => numericKeyDown(e, { allowDecimal: false }),
  parser: (v) => numericParser(v, { allowDecimal: false }),
  inputMode: 'numeric',
};

/**
 * Returns onFocus/onBlur handlers that clear 0 on focus and restore 0 on blur.
 * Only triggers when value is exactly 0 (strict equality).
 * @param {number|null} value - current value of the InputNumber
 * @param {function} onChange - the onChange handler to call
 * @returns {{ onFocus: function, onBlur: function }}
 */
export const getZeroClearHandlers = (value, onChange) => ({
  onFocus: () => { if (value === 0) onChange(null); },
  onBlur: () => { if (value === null || value === undefined || value === '') onChange(0); },
});

/**
 * Formats a prefixed document id as it is typed or pasted: `CST/` + `YY-YY/NNNN` (cost sheets), `SG/` + the same
 * (orders). Only the digits count; the dash after the first two and the slash after the next two are put in.
 *
 * The digits are read after the prefix when the text starts with it, and from the whole text otherwise, so pasting
 * or filling `26-27/1070` over a selection, or typing a digit over a selected id, keeps every digit (it used to drop
 * the first characters as if they were the prefix). Backspacing a separator also removes the digit before it.
 */
export const formatPrefixedId = (raw, prev, prefix) => {
  const text = raw || '';
  const before = prev || '';
  const isDeleting = text.length < before.length;
  const rest = text.startsWith(prefix) ? text.slice(prefix.length) : text;
  let digits = rest.replace(/[^0-9]/g, '');
  if (!digits) return prefix;
  // Backspace over a separator at the end also removes the digit before it, so it does not look stuck
  if (isDeleting && text.startsWith(prefix) && before.length === text.length + 1) {
    const removedChar = before[text.length];
    if (removedChar === '-' || removedChar === '/') digits = digits.slice(0, -1);
  }
  let result = prefix;
  for (let i = 0; i < digits.length; i += 1) {
    if (i === 2) result += '-';
    if (i === 4) result += '/';
    result += digits[i];
  }
  // A complete segment gets its separator at once while typing forward
  if (!isDeleting) {
    if (digits.length === 2) result += '-';
    if (digits.length === 4) result += '/';
  }
  return result;
};

/**
 * onKeyDown handler for auto-formatted ID inputs (CostingId, Order No).
 * Only allows digits; blocks Delete key entirely; blocks Backspace into the prefix.
 * @param {KeyboardEvent} e
 * @param {string} prefix - the fixed prefix (e.g. 'CST/' or 'SG/')
 */
export function formattedIdKeyDown(e, prefix) {
  // Allow Ctrl/Cmd combos (copy, paste, select all, undo)
  if (e.ctrlKey || e.metaKey) return;
  // Allow digits 0-9
  if (/^[0-9]$/.test(e.key)) return;
  // Allow navigation keys (except Delete and Backspace — handled below)
  if (['Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  // Backspace: block if cursor is at or before the prefix
  if (e.key === 'Backspace') {
    const pos = e.target.selectionStart;
    if (pos <= prefix.length) e.preventDefault();
    return;
  }
  // Block Delete key and all other keys
  e.preventDefault();
}
