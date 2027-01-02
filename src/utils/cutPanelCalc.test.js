import { describe, it, expect } from 'vitest';
import {
  calcRequiredQty, colourQtyWithAllowance, draftSaveErrors, expandSelection, hasApprovedBom, orderQtyWithAllowance, recalcLine,
} from './cutPanelCalc';
import { CPR_VAL } from './cutPanelConstants';

// A Cut Panel Requirement asks for the order's garment quantity plus the allowance. A panel's
// panels-per-garment (Parts master) does not multiply it: a body cut in two panels was asked for
// twice the order (production defect, 2026-11-21).
const order = {
  sizes: ['M', 'L'],
  colors: [{ name: 'Black', qty: 301 }],
  qtyMatrix: { Black: { M: 200, L: 101 } },
};
const fabric = { id: 7, code: 'FAB-1', name: 'Single Jersey', consumption: 1 };
const body = { id: 3, partName: 'Body', panelsPerGarment: 2 };
const printing = { id: 5, processName: 'Panel Printing' };

describe('calcRequiredQty', () => {
  it('is the garment quantity plus the allowance, rounded up', () => {
    expect(calcRequiredQty(100, 10)).toBe(110);
    expect(calcRequiredQty(101, 2.5)).toBe(104); // 103.525
    expect(calcRequiredQty(0, 10)).toBe(0);
  });
});

describe('a panel cut twice per garment', () => {
  const added = expandSelection({
    fabric, colorNames: ['Black'], panels: [body], processes: [printing],
    allowancePct: 0, order, existingLines: [], lastLineNo: 0,
  }).lines[0];

  it('asks for the order quantity, not double it', () => {
    expect(added.sizes.M).toEqual({ baseQty: 200, calculatedQty: 200, requiredQty: 200 });
    expect(added.sizes.L).toEqual({ baseQty: 101, calculatedQty: 101, requiredQty: 101 });
  });

  it('still records the panels per garment from the master', () => {
    expect(added.panelsPerGarment).toBe(2);
  });

  it('recalculates to the order quantity plus the allowance', () => {
    const again = recalcLine({ ...added, allowancePct: 2.5 }, order);
    expect(again.sizes.M.calculatedQty).toBe(205);
    expect(again.sizes.L.calculatedQty).toBe(104);
  });
});

// The order context names the order's latest BOM even when it is not released (U067).
describe('an order with an approved BOM (VAL-02)', () => {
  const draft = { orderId: 9, lines: [] };

  it('is one whose BOM is released', () => {
    expect(hasApprovedBom({ bomId: 4, bomStatus: 'CREATED' })).toBe(true);
  });

  it('is not one whose latest BOM is a draft, or one with no BOM', () => {
    expect(hasApprovedBom({ bomId: 4, bomStatus: 'DRAFT' })).toBe(false);
    expect(hasApprovedBom({ bomId: null, bomStatus: null })).toBe(false);
    expect(hasApprovedBom(null)).toBe(false);
  });

  it('blocks Save Draft until the BOM is released', () => {
    expect(draftSaveErrors(draft, { ...order, bomId: 4, bomStatus: 'DRAFT' })).toEqual([CPR_VAL.VAL_02]);
    expect(draftSaveErrors(draft, { ...order, bomId: 4, bomStatus: 'CREATED' })).toEqual([]);
  });
});

// The header's "incl. allowance" figures round each size up, as the lines do (U072).
describe('order quantity with the allowance', () => {
  const twoColours = {
    sizes: ['S', 'M', 'L'],
    colors: [{ name: 'Black', qty: 21 }, { name: 'White', qty: 10 }],
    qtyMatrix: { Black: { S: 7, M: 7, L: 7 }, White: { S: 10 } },
  };

  it("is a colour's sizes, each rounded up, summed", () => {
    expect(colourQtyWithAllowance(twoColours, 'Black', 5)).toBe(24); // 8 + 8 + 8, not ROUNDUP(22.05) = 23
    expect(colourQtyWithAllowance(twoColours, 'White', 5)).toBe(11);
    expect(colourQtyWithAllowance(twoColours, 'Navy', 5)).toBe(0);
  });

  it("is every colour's, for the whole order", () => {
    expect(orderQtyWithAllowance(twoColours, 5)).toBe(35);
    expect(orderQtyWithAllowance(twoColours, 0)).toBe(31);
  });
});
