import { describe, expect, it } from 'vitest';
import { gpoReducer, initialGpoState, newGpoDoc } from './gpoReducer';

const loaded = (lines) => gpoReducer(initialGpoState, { type: 'LOADED', doc: { ...newGpoDoc(), lines } });

describe('gpoReducer LAST_RATES (a picked vendor\'s last rates)', () => {
  it('fills only the rates still empty, by UOM', () => {
    const state = loaded([
      { key: 'L1', uom: 'PIECE', poQty: 10, rate: null },
      { key: 'L2', uom: 'PIECE', poQty: 10, rate: 7 },
      { key: 'L3', uom: 'KG', poQty: 10, rate: null },
    ]);
    const next = gpoReducer(state, { type: 'LAST_RATES', byKey: { PIECE: 4.5 } });
    expect(next.doc.lines.map((l) => l.rate)).toEqual([4.5, 7, null]);
    expect(next.dirty).toBe(true);
  });

  it('applies to the lines as they are now, keeping what was typed while the rates were fetched', () => {
    let state = loaded([{ key: 'L1', uom: 'PIECE', poQty: 10, rate: null }]);
    state = gpoReducer(state, { type: 'LINE_PATCH', key: 'L1', patch: { poQty: 25 } });
    const next = gpoReducer(state, { type: 'LAST_RATES', byKey: { PIECE: 3 } });
    expect(next.doc.lines[0]).toMatchObject({ poQty: 25, rate: 3 });
  });
});
