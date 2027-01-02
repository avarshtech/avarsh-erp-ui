import { describe, expect, it } from 'vitest';
import { subtotalsByUom } from './jobWorkPoCalc';
import { totalQuantityText } from './jobWorkPoPrint';

describe('totalQuantityText (the vendor copy\'s Total quantity)', () => {
  it('states a per-kg PO in kilograms, not its piece count', () => {
    const byUom = subtotalsByUom([{ poQty: 500, uom: 'KG', billingQty: 150, rate: 2 }]);
    expect(totalQuantityText(byUom)).toBe('150 Kg');
  });

  it('states a per-dozen PO in dozens', () => {
    const byUom = subtotalsByUom([{ poQty: 600, uom: 'DOZEN', rate: 24 }]);
    expect(totalQuantityText(byUom)).toBe('50 Dozen');
  });

  it('keeps pieces as pieces, and part dozens to three decimals', () => {
    const byUom = subtotalsByUom([
      { poQty: 120, uom: 'PIECE', rate: 3 }, { poQty: 80, uom: 'PIECE', rate: 3 },
      { poQty: 610, uom: 'DOZEN', rate: 24 },
    ]);
    expect(totalQuantityText(byUom)).toBe('200 Piece · 50.833 Dozen');
  });
});
