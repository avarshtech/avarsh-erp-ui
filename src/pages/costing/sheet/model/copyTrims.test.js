// Copy Trims from Existing Costing: the pure rules.
//   npx vitest run src/pages/costing/sheet/model/copyTrims.test.js
import { describe, test, expect } from 'vitest';
import { hydrateRows } from './rowFactory';
import {
  DUPLICATE_RULES, buildApplyRows, countDuplicates, countRows, pickTrims, sameTrim, sourceProblem, toNewRows,
} from './copyTrims';

const source = {
  id: 7, costingId: 'CST/1', currency: 'INR',
  fabricRows: [{ id: 1, fabricType: 'Cotton', consumption: 2, fabricPrice: 100 }],
  localTrims: [
    { id: 11, itemId: 1, variantId: 10, item: 'Button 18L', code: 'BTN-18', consumption: 8, cost: 2, price: 16, wastagePct: 5, uomSymbol: 'PCS' },
    { id: 12, itemId: 2, variantId: 20, item: 'Zip', code: 'ZIP', consumption: 1, cost: 12 },
  ],
  importedTrims: [{ id: 13, itemId: 3, variantId: 30, item: 'Label', consumption: 1, costUsd: 0.3 }],
  manufacturingRows: [{ id: 2, process: 'Sewing', cost: 40 }],
  overheadRows: [{ id: 3, description: 'Freight', cost: 5 }],
};
const copied = () => toNewRows(pickTrims(source));
const own = () => hydrateRows('localTrim', [
  { itemId: 1, variantId: 10, item: 'Button 18L', code: 'BTN-18', consumption: 20, cost: 1, wastagePct: 3, uom: 'PCS' },
  { itemId: 9, variantId: 90, item: 'Hook', code: 'HK', consumption: 4, cost: 1 },
]);

describe('picking and mapping', () => {
  test('only trim rows are picked and counted', () => {
    const picked = pickTrims(source);
    expect(Object.keys(picked)).toEqual(['localTrim', 'importedTrim']);
    expect(countRows(picked)).toBe(3);
  });

  test('excluded fields and source ids do not come along; price does, amount is recalculated', () => {
    const [btn] = toNewRows(pickTrims(source)).localTrim;
    expect(btn).toMatchObject({ itemId: 1, variantId: 10, item: 'Button 18L', code: 'BTN-18', cost: 2, consumption: '', price: 0 });
    expect(btn.id).toBeUndefined();
    expect(btn.wastagePct).toBeUndefined();
    expect(btn.key).toMatch(/^lt_\d+$/);
    expect(toNewRows(pickTrims(source)).importedTrim[0]).toMatchObject({ costUsd: 0.3, priceUsd: 0 });
  });

  test('every copied row gets its own fresh key', () => {
    const keys = Object.values(toNewRows(pickTrims(source))).flat().map((r) => r.key);
    expect(new Set(keys).size).toBe(3);
  });
});

describe('matching', () => {
  test('same item and variant ids match; same item, other variant does not', () => {
    expect(sameTrim({ itemId: 1, variantId: 10 }, { itemId: 1, variantId: 10 })).toBe(true);
    expect(sameTrim({ itemId: 1, variantId: 10 }, { itemId: 1, variantId: 11 })).toBe(false);
  });
  test('without ids it falls back to code, then name', () => {
    expect(sameTrim({ code: 'btn-18' }, { code: 'BTN-18 ' })).toBe(true);
    expect(sameTrim({ item: 'Zip' }, { item: 'zip' })).toBe(true);
    expect(sameTrim({ item: 'Zip' }, { item: 'Hook' })).toBe(false);
  });
});

describe('replace', () => {
  test('a match keeps the current consumption and wastage and takes the source price; others come in empty', () => {
    const rows = buildApplyRows({ mode: 'replace', current: { localTrim: own(), importedTrim: [] }, copied: copied() });
    expect(rows.localTrim).toHaveLength(2);
    expect(rows.localTrim[0]).toMatchObject({ item: 'Button 18L', consumption: 20, wastagePct: 3, cost: 2, price: 40 });
    expect(rows.localTrim[1]).toMatchObject({ item: 'Zip', consumption: '', price: 0 });
    expect(rows.localTrim.find((r) => r.item === 'Hook')).toBeUndefined();
    expect(rows.importedTrim).toHaveLength(1);
  });
});

describe('append', () => {
  const run = (rule) => buildApplyRows({ mode: 'append', current: { localTrim: own(), importedTrim: [] }, copied: copied(), rule }).localTrim;
  test('duplicates are counted', () => {
    expect(countDuplicates({ localTrim: own(), importedTrim: [] }, copied())).toBe(1);
  });
  test('skip (default) leaves the duplicate out', () => {
    const rows = run(DUPLICATE_RULES.SKIP);
    expect(rows.map((r) => r.item)).toEqual(['Button 18L', 'Hook', 'Zip']);
    expect(rows[0].cost).toBe(1);
  });
  test('update takes the source price on the existing row, keeping its key and consumption', () => {
    const current = own();
    const rows = buildApplyRows({ mode: 'append', current: { localTrim: current, importedTrim: [] }, copied: copied(), rule: DUPLICATE_RULES.UPDATE }).localTrim;
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ key: current[0].key, cost: 2, consumption: 20, price: 40 });
  });
  test('add keeps the duplicate as a new row', () => {
    expect(run(DUPLICATE_RULES.ADD)).toHaveLength(4);
  });
});

describe('guards', () => {
  test('the sheet cannot be its own source, by id or by costing number', () => {
    expect(sourceProblem(source, { id: 7 })).toMatch(/cannot be its own/);
    expect(sourceProblem(source, { id: 8, costingId: 'cst/1' })).toMatch(/cannot be its own/);
    expect(sourceProblem(source, { id: 8, costingId: 'CST/2' })).toBeNull();
    expect(sourceProblem(null, {})).toMatch(/Invalid Costing ID/);
  });
  test('a source without trims counts zero', () => {
    expect(countRows(pickTrims({ fabricRows: source.fabricRows }))).toBe(0);
  });
});
