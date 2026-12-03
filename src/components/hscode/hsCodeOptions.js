/**
 * What the HS code picker offers (Export Docs Phase 7): the master's codes a search answered, the code a field already
 * holds, and, for a whole 8-digit code the master lacks, an option that adds it. Pure, so the picker's rules are tested
 * without a browser (hsCodeOptions.test.js).
 */

/** An 8-digit ITC-HS code, the only kind the master keeps. */
export const HS_CODE_PATTERN = /^\d{8}$/;

/** The value of the option that adds the typed code to the master; never a code itself. */
export const ADD_OPTION = '__add_hs_code__';

/** Why the add option is disabled: the right to ask an admin for. */
export const ADD_HINT = 'You need "Style Master → Add" permission to add an HS code. Ask an admin.';

/** A master row as the picker offers it: the code, which the field shows once picked, and its description. */
export const hsOptionOf = (row) => ({ value: row.code, label: row.code, description: row.description || '' });

/** The typed text as a code the add dialog can start from: only a whole 8-digit code, spaces ignored. */
export const codeToAdd = (typed) => {
  const text = String(typed ?? '').replace(/\s/g, '');
  return HS_CODE_PATTERN.test(text) ? text : '';
};

/**
 * The picker's options:
 * - the codes the search answered, in the master's order (by code);
 * - the value the field holds, first, when the answer lacks it (a retired code a style or line still holds, one from
 *   before the master, or one the search left out), so the field always shows it;
 * - last, when `addable` is a code the answer lacks, the option that adds it: disabled, naming the right, for a user
 *   without it.
 */
export const hsCodeOptions = (rows, { value = null, addable = '', canAdd = false } = {}) => {
  const out = (rows || []).map(hsOptionOf);
  if (value && !out.some((o) => o.value === value)) out.unshift({ value, label: value, description: '' });
  if (addable && !out.some((o) => o.value === addable)) {
    out.push({
      value: ADD_OPTION,
      label: `+ Add ${addable} to the HS master`,
      code: addable,
      disabled: !canAdd,
      title: canAdd ? undefined : ADD_HINT,
    });
  }
  return out;
};
