/**
 * Line grids that save only their filled rows (a parts replacement request, a free-text panel issue) used to drop a
 * half-filled row without a word, so a part or a panel never reached the next department. A row nothing was entered
 * in is still left out; a row with something entered and a required cell empty is refused, and named.
 *
 * `fields` = [{ key, label, filled?, optional? }]: `filled(value)` says whether the cell counts as entered (default:
 * not null and not blank); an `optional` field is never reported missing, but a value in it makes the row entered.
 */
const hasValue = (v) => v != null && String(v).trim() !== '';

const isFilled = (field, row) => (field.filled || hasValue)(row[field.key]);

/** 'size', 'size and part', 'size, part and pieces'. */
const listOf = (labels) => (labels.length < 2 ? labels.join('')
  : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`);

/** Whether anything was entered in the row. */
export const rowEntered = (row, fields) => fields.some((f) => isFilled(f, row));

/** Whether every required cell of the row is entered. */
export const rowComplete = (row, fields) => fields.every((f) => f.optional || isFilled(f, row));

/**
 * The first entered row with a required cell empty, as a sentence ('Row 3 is missing the damage reason'), or null
 * when every row is either complete or blank. Rows are numbered from 1, as the grid shows them.
 */
export const incompleteRowMessage = (rows, fields) => {
  const index = (rows || []).findIndex((row) => rowEntered(row, fields) && !rowComplete(row, fields));
  if (index < 0) return null;
  const missing = fields.filter((f) => !f.optional && !isFilled(f, rows[index])).map((f) => f.label);
  return `Row ${index + 1} is missing the ${listOf(missing)}`;
};
