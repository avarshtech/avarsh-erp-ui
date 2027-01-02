/**
 * The rules behind MaskedInput, kept apart from the component so they can be tested.
 *
 * <p>A masked field is all edge cases: deleting a digit in the middle, backspacing over a
 * separator, typing into a field that is already full. None of them are reachable through a
 * render test and all of them are arithmetic, so they live here.</p>
 */

/** Lay digits into the template, stopping where the digits run out. */
export const layout = (digits, template) => {
  let out = '';
  let d = 0;
  for (const ch of template) {
    if (d >= digits.length) break;
    if (ch === '#') { out += digits[d]; d += 1; } else { out += ch; }
  }
  // A separator that the next digit sits behind is shown now, not later: it is
  // what moves the caret into the minutes without the user pressing anything.
  const next = template[out.length];
  return next && next !== '#' && digits.length > 0 ? out + next : out;
};

export const countDigits = (text) => (text.match(/\d/g) ?? []).length;

/** How many digit slots a template has. */
export const slotsIn = (template) => template.split('').filter((c) => c === '#').length;

/**
 * Where the caret belongs once {@code n} digits sit to its left.
 *
 * <p>Steps over a separator the caret has just reached, so the next digit goes into the next
 * group rather than stalling against the slash.</p>
 */
export const caretForDigit = (n, template) => {
  if (n <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < template.length; i += 1) {
    if (template[i] !== '#') continue;
    seen += 1;
    if (seen < n) continue;
    let pos = i + 1;
    while (pos < template.length && template[pos] !== '#') pos += 1;
    return pos;
  }
  return template.length;
};

/**
 * One keystroke, as digits and a caret.
 *
 * @param digits   the digits before the edit
 * @param template e.g. '##/##/####'
 * @param raw      the input's value straight after the browser applied the keystroke
 * @param caret    the input's selectionStart at that moment
 * @returns {{digits: string, caret: number}} what to store and where to put the caret back
 */
export const applyEdit = ({ digits, template, raw, caret }) => {
  const max = slotsIn(template);
  const shown = layout(digits, template);
  const typed = raw.replace(/\D/g, '');
  let before = countDigits(raw.slice(0, caret));
  let next = typed.slice(0, max);

  if (typed.length > max && digits.length === max && before > 0) {
    // The field is full and a digit was typed into it. Replace the slot it was typed into
    // rather than pushing the tail along and dropping the year's last figure.
    const at = before - 1;
    next = digits.slice(0, at) + typed[at] + digits.slice(at + 1);
  } else if (next.length === digits.length && raw.length < shown.length && before > 0) {
    // Backspacing over a separator leaves the digits unchanged, so the keystroke would do
    // nothing at all. Take the digit before it instead.
    next = next.slice(0, before - 1) + next.slice(before);
    before -= 1;
  }

  return { digits: next, caret: caretForDigit(before, template) };
};
