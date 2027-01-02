// Node-only: each fabric line's own CAD figure on a Cutting PO (finding U127) - typed on its row, saved by its BOM
// line, and shown again when the PO is opened.
//   npx vitest run src/pages/po/components/fabricCads.test.js
import { describe, test, expect } from 'vitest';
import { withCad, fabricCadsOf, withStoredCads } from './fabricCads';

// The body fabric in two colours (one item), a rib of the same item, and a collar of another item, in BOM line order
const ROWS = [
  { key: 'KNI-0', bomLineId: 101, itemId: 4, bomPerPc: 250, cadPerPc: 250 },
  { key: 'KNI-1', bomLineId: 102, itemId: 4, bomPerPc: 250, cadPerPc: 250 },
  { key: 'KNI-2', bomLineId: 103, itemId: 4, bomPerPc: 30, cadPerPc: 250 },
  { key: 'COL-3', bomLineId: 104, itemId: 9, bomPerPc: 12, cadPerPc: 12 },
];
const cads = (rows) => rows.map((r) => r.cadPerPc);

describe('withCad', () => {
  test('the first row is the main fabric: its figure goes on every row of its item, as before', () => {
    const rows = withCad(ROWS, 0, 240);
    expect(cads(rows)).toEqual([240, 240, 240, 12]);
    expect(rows.some((r) => r.cadOwn)).toBe(false);
  });

  test("a figure typed on another row is that row's own, and the main fabric's no longer overwrites it", () => {
    const rib = withCad(ROWS, 2, 32);
    expect(cads(rib)).toEqual([250, 250, 32, 12]);
    expect(rib[2].cadOwn).toBe(true);
    // The main fabric's figure changes after: the rib keeps its own
    expect(cads(withCad(rib, 0, 240))).toEqual([240, 240, 32, 12]);
  });

  test("a figure on another item's row changes that row only", () => {
    expect(cads(withCad(ROWS, 3, 14))).toEqual([250, 250, 250, 14]);
  });

  test('a cleared figure is no figure: the row follows the main fabric again', () => {
    const cleared = withCad(withCad(ROWS, 2, 32), 2, null);
    expect(cleared[2]).toMatchObject({ cadPerPc: null, cadOwn: false });
    expect(cads(withCad(cleared, 0, 240))).toEqual([240, 240, 240, 12]);
    expect(withCad(ROWS, 3, 0)[3].cadOwn).toBe(false);
  });
});

describe('fabricCadsOf', () => {
  test("every row's own figure by its BOM line; the main fabric's goes as the PO's one figure, not here", () => {
    const rows = withCad(withCad(withCad(ROWS, 0, 240), 2, 32), 3, 14);
    expect(fabricCadsOf(rows)).toEqual([{ bomLineId: 103, cadPerPc: 32 }, { bomLineId: 104, cadPerPc: 14 }]);
  });

  test('none is an empty list, so clearing the last figure clears it on save', () => {
    expect(fabricCadsOf(ROWS)).toEqual([]);
    expect(fabricCadsOf(withCad(withCad(ROWS, 2, 32), 2, null))).toEqual([]);
    expect(fabricCadsOf(undefined)).toEqual([]);
  });

  test('a row without a BOM line is not sent', () => {
    expect(fabricCadsOf([{ key: 'X-0', cadPerPc: 5, cadOwn: true }])).toEqual([]);
  });
});

describe('withStoredCads', () => {
  test("the PO's stored figures go back on their lines, each as the line's own", () => {
    const rows = withStoredCads(ROWS, [{ bomLineId: 103, cadPerPc: 32 }]);
    expect(cads(rows)).toEqual([250, 250, 32, 12]);
    expect(rows.map((r) => Boolean(r.cadOwn))).toEqual([false, false, true, false]);
    // ...and are saved again as they were
    expect(fabricCadsOf(rows)).toEqual([{ bomLineId: 103, cadPerPc: 32 }]);
  });

  test('no stored figures (none kept, or an API that answers no such field): the rows as they are', () => {
    expect(withStoredCads(ROWS, [])).toBe(ROWS);
    expect(withStoredCads(ROWS, undefined)).toBe(ROWS);
    expect(withStoredCads(ROWS, [{ bomLineId: 103, cadPerPc: 0 }])).toBe(ROWS);
  });
});
