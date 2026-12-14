// Golden tests: the cost sheet's unsaved-changes and undo rules, as they behave today (2026-10-12).
//   npx vitest run src/pages/costing/sheet/model/sheetReducer.test.js
import { describe, test, expect } from 'vitest';
import { initialSheet, isDirty, sheetReducer, undoHeader } from './sheetReducer';

const run = (actions, state = initialSheet()) => actions.reduce(sheetReducer, state);

describe('unsaved changes are a revision count', () => {
  test('every edit bumps the revision; a save marks the revision it sent', () => {
    const edited = run([{ type: 'ADD_ROW', section: 'overhead' }, { type: 'SET_NOTE', note: 'fabric', value: 'x' }]);
    expect(edited.rev).toBe(2);
    expect(isDirty(edited)).toBe(true);
    expect(isDirty(sheetReducer(edited, { type: 'MARK_SAVED', rev: 2 }))).toBe(false);
  });

  test('an autosave that returns after further typing leaves the sheet dirty, and never moves back', () => {
    const typedOn = run([{ type: 'SET_NOTE', note: 'fabric', value: 'a' }, { type: 'SET_NOTE', note: 'fabric', value: 'ab' }]);
    const saved = sheetReducer(typedOn, { type: 'MARK_SAVED', rev: 1 });
    expect(isDirty(saved)).toBe(true);
    expect(sheetReducer(sheetReducer(saved, { type: 'MARK_SAVED', rev: 2 }), { type: 'MARK_SAVED', rev: 1 }).savedRev).toBe(2);
  });

  test('loading, a checkpoint and an unknown action are not edits', () => {
    expect(run([{ type: 'LOAD', sheet: {} }]).rev).toBe(0);
    expect(run([{ type: 'CHECKPOINT' }]).rev).toBe(0);
    const state = initialSheet();
    expect(sheetReducer(state, { type: 'NO_SUCH_ACTION' })).toBe(state);
  });
});

describe('undo is for batches', () => {
  test('a removal can be undone; a keystroke-sized edit cannot', () => {
    const added = run([{ type: 'ADD_ROW', section: 'overhead', row: { key: 'o_x', cost: 5 } }]);
    expect(added.undo).toHaveLength(0);
    const removed = sheetReducer(added, { type: 'REMOVE_ROW', section: 'overhead', key: 'o_x' });
    expect(removed.sections.overhead).toEqual([]);
    const undone = sheetReducer(removed, { type: 'UNDO' });
    expect(undone.sections.overhead).toEqual([{ key: 'o_x', cost: 5 }]);
    expect(undone.undo).toHaveLength(0);
  });

  test('a row update re-derives its amount', () => {
    const state = run([
      { type: 'ADD_ROW', section: 'localTrim', row: { key: 'lt_x', consumption: 2, cost: 3, price: 6 } },
      { type: 'UPDATE_ROW', section: 'localTrim', key: 'lt_x', patch: { cost: 4 } },
    ]);
    expect(state.sections.localTrim[0]).toMatchObject({ cost: 4, price: 8 });
  });

  test('at most 20 undo steps are kept', () => {
    const removals = Array.from({ length: 25 }, () => ({ type: 'REMOVE_ROW', section: 'overhead', key: 'none' }));
    expect(run(removals).undo).toHaveLength(20);
  });
});

// U088: a template saved from a USD sheet, applied to an INR one, also set the currency; Undo
// brought the INR rows back but left the sheet in USD.
describe('undo also gives back the header fields a batch set', () => {
  const inr = { currency: 'INR', quoteCurrency: 'USD' };

  test('a batch that sets header fields keeps them, as they were, for Undo to set back', () => {
    const applied = sheetReducer(initialSheet(), {
      type: 'APPLY_ROWS', mode: 'replace', rows: { overhead: [{ key: 'o_t', cost: 2 }] }, header: inr,
    });
    expect(undoHeader(applied)).toEqual(inr);
    const undone = sheetReducer(applied, { type: 'UNDO' });
    expect(undone.sections.overhead).toEqual([]);
    expect(undone).not.toHaveProperty('header');
    expect(undoHeader(undone)).toBeNull();
  });

  test('a copied sheet and a checkpointed batch carry their header the same way', () => {
    const copied = sheetReducer(initialSheet(), { type: 'APPLY_SHEET', sheet: { sections: initialSheet().sections }, header: { buyerId: 7 } });
    expect(undoHeader(copied)).toEqual({ buyerId: 7 });
    const checkpoint = sheetReducer(initialSheet(), { type: 'CHECKPOINT', header: { sizes: ['S'] } });
    expect(undoHeader(checkpoint)).toEqual({ sizes: ['S'] });
  });

  test('a batch that leaves the header alone has none to set back', () => {
    const removed = run([{ type: 'ADD_ROW', section: 'overhead', row: { key: 'o_x' } }, { type: 'REMOVE_ROW', section: 'overhead', key: 'o_x' }]);
    expect(undoHeader(removed)).toBeNull();
    expect(undoHeader(initialSheet())).toBeNull();
  });

  test('commercials changed after the snapshot come back with the rows', () => {
    const state = run([
      { type: 'APPLY_ROWS', mode: 'replace', rows: { overhead: [{ key: 'o_t' }] }, header: inr },
      { type: 'SET_COMMERCIAL', patch: { profitPct: 12 } },
      { type: 'UNDO' },
    ]);
    expect(state.commercial.profitPct).toBe(0);
  });
});
