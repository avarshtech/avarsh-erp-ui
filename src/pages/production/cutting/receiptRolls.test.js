import { describe, expect, it } from 'vitest';
import { receiptRoll, rollFabric } from './receiptRolls';

// What inventory issues a roll as: the item's name with its attributes, well past a fabric type's 100 characters
const LONG = 'Cotton Elastane Single Jersey Combed Compact Bio Washed Silicone Finished 180 GSM Open Width - '
  + 'Color: 18-1655 TCX / Mars Red, Composition: 95% Cotton 5% Elastane, Width: 72 inch';

const issued = {
  id: null, materialIssueItemId: 41, fabricStockId: 7, rollNo: 'R-001', itemCode: 'FAB-001',
  fabricType: null, fabricDescription: LONG, color: 'Mars Red', shadeLot: 'A', weight: 24.5, uom: 'KG',
};

describe('receiptRoll', () => {
  it('sends a long description whole and in its own field, never as the fabric type', () => {
    expect(LONG.length).toBeGreaterThan(100);
    const saved = receiptRoll(issued, true);
    expect(saved.fabricDescription).toBe(LONG);
    expect(saved.fabricType).toBeNull();
  });

  it('keeps the roll it was issued as, and whether it arrived', () => {
    expect(receiptRoll(issued, false)).toEqual({
      id: null, materialIssueItemId: 41, fabricStockId: 7, rollNo: 'R-001',
      fabricType: null, fabricDescription: LONG, color: 'Mars Red', shadeLot: 'A', weight: 24.5, uom: 'KG',
      received: false,
    });
  });

  it('keeps the fabric type of a receipt saved before the description had its own field', () => {
    const saved = receiptRoll({ ...issued, id: 12, fabricType: 'Single Jersey', fabricDescription: null }, true);
    expect(saved.fabricType).toBe('Single Jersey');
    expect(saved.fabricDescription).toBeNull();
  });
});

describe('rollFabric', () => {
  it('lists the description, else the fabric type, else a dash', () => {
    expect(rollFabric(issued)).toBe(LONG);
    expect(rollFabric({ fabricType: 'Single Jersey' })).toBe('Single Jersey');
    expect(rollFabric({})).toBe('—');
  });
});
