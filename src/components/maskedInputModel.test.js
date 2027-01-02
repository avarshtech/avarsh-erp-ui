import { describe, test, expect } from 'vitest';
import { layout, caretForDigit, applyEdit } from './maskedInputModel';

const DATE = '##/##/####';
const TIME = '##:##';

/**
 * A keystroke, as the browser hands it over: it has already applied the edit to the value,
 * and selectionStart is where it left the caret.
 */
const keystroke = (digits, template, raw, caret) => applyEdit({ digits, template, raw, caret });

/** Type one digit at the caret of a field currently holding `digits`. */
const type = (digits, template, key, caret) => {
  const shown = layout(digits, template);
  const at = caret ?? shown.length;
  return keystroke(digits, template, shown.slice(0, at) + key + shown.slice(at), at + 1);
};

/** Backspace the character before the caret. */
const backspace = (digits, template, caret) => {
  const shown = layout(digits, template);
  const at = caret ?? shown.length;
  return keystroke(digits, template, shown.slice(0, at - 1) + shown.slice(at), at - 1);
};

describe('typing a date from empty', () => {
  test('fills the slots and steps over the separators by itself', () => {
    let state = { digits: '', caret: 0 };
    for (const key of '30112026') {
      state = type(state.digits, DATE, key, state.caret);
    }
    expect(state.digits).toBe('30112026');
    expect(layout(state.digits, DATE)).toBe('30/11/2026');
  });

  test('puts the caret past the separator once a group is full', () => {
    const state = type('3', DATE, '0', 1);
    expect(state.digits).toBe('30');
    // "30/" is on screen and the caret is after the slash, ready for the month
    expect(caretForDigit(2, DATE)).toBe(3);
    expect(state.caret).toBe(3);
  });
});

describe('correcting the day of a full date', () => {
  // The reported case: 31/12/2026, delete the 1 of 31, type 0, expect 30/12/2026.
  test('deletes the second digit of the day and leaves the caret in its place', () => {
    const afterDelete = backspace('31122026', DATE, 2);

    expect(afterDelete.digits).toBe('3122026');
    expect(afterDelete.caret).toBe(1);
  });

  test('puts the typed digit back into the day, not at the end', () => {
    const afterDelete = backspace('31122026', DATE, 2);
    const afterType = type(afterDelete.digits, DATE, '0', afterDelete.caret);

    expect(afterType.digits).toBe('30122026');
    expect(layout(afterType.digits, DATE)).toBe('30/12/2026');
  });
});

describe('a field that is already full', () => {
  test('overwrites the slot typed into rather than shunting the year off the end', () => {
    // Caret after "30/", so the 5 goes into the month's first slot.
    const state = type('30122026', DATE, '5', 3);

    expect(state.digits).toBe('30522026');
    expect(layout(state.digits, DATE)).toBe('30/52/2026');
  });

  test('keeps every digit: a full field never loses the year to an insert', () => {
    const state = type('30122026', DATE, '9', 1);
    expect(state.digits).toHaveLength(8);
    expect(state.digits.slice(2)).toBe('122026');
  });
});

describe('backspacing over a separator', () => {
  test('takes the digit before it, since the separator is the template\'s own', () => {
    // Caret just after the slash in "30/", backspace removes the slash from the value
    const state = backspace('30', DATE, 3);

    expect(state.digits).toBe('3');
    expect(state.caret).toBe(1);
  });
});

describe('the same rules drive a time field', () => {
  test('types 09:30 and steps over the colon', () => {
    let state = { digits: '', caret: 0 };
    for (const key of '0930') {
      state = type(state.digits, TIME, key, state.caret);
    }
    expect(layout(state.digits, TIME)).toBe('09:30');
  });

  test('corrects the minutes in place', () => {
    const afterDelete = backspace('0930', TIME, 5);
    const afterType = type(afterDelete.digits, TIME, '5', afterDelete.caret);

    expect(layout(afterType.digits, TIME)).toBe('09:35');
  });
});
