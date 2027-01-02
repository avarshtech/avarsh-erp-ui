import { describe, expect, it } from 'vitest';
import { expandSelection, setSizeQty } from '../../../utils/cutPanelCalc';
import { buildGridRows } from './cprGridRows';
import { gridStructureKey } from './cprLiveLines';

// The CPR grid stays fast on a large plan (U054) because a quantity edit leaves the grid's
// structure alone and an unchanged line keeps its row object.
const order = {
  sizes: ['S', 'M'],
  colors: [{ name: 'Navy', qty: 30 }, { name: 'Red', qty: 20 }],
  qtyMatrix: { Navy: { S: 10, M: 20 }, Red: { S: 5, M: 15 } },
};
const { lines } = expandSelection({
  fabric: { id: 1, code: 'F1', name: 'Jersey' },
  colorNames: ['Navy', 'Red'],
  panels: [{ id: 1, partName: 'Front' }, { id: 2, partName: 'Back' }],
  processes: [{ id: 1, processName: 'Print' }],
  allowancePct: 0, order, existingLines: [], lastLineNo: 0,
});
const editFirst = (ls, patch) => ls.map((l, i) => (i === 0 ? patch(l) : l));

describe('CPR grid rows', () => {
  it('a quantity edit leaves the grid structure unchanged', () => {
    const edited = editFirst(lines, (l) => setSizeQty(l, 'S', 99));
    expect(gridStructureKey(edited)).toBe(gridStructureKey(lines));
  });

  it('a new sequence, an added line or a removed line changes the structure', () => {
    expect(gridStructureKey(editFirst(lines, (l) => ({ ...l, sequenceNo: 7 })))).not.toBe(gridStructureKey(lines));
    expect(gridStructureKey(lines.slice(1))).not.toBe(gridStructureKey(lines));
  });

  it('an unchanged line keeps its row object; the edited line gets a new one', () => {
    const before = buildGridRows(lines, order, 0, new Set());
    const edited = editFirst(lines, (l) => setSizeQty(l, 'S', 99));
    const after = buildGridRows(edited, order, 0, new Set());
    const rowOf = (rows, key) => rows.find((r) => r.type === 'line' && r.key === key);
    expect(rowOf(after, lines[1].key)).toBe(rowOf(before, lines[1].key));
    expect(rowOf(after, lines[0].key)).not.toBe(rowOf(before, lines[0].key));
    expect(rowOf(after, lines[0].key).sizes.S.requiredQty).toBe(99);
  });

  it('groups lines by fabric and colour, each group with its order-quantity row', () => {
    const rows = buildGridRows(lines, order, 0, new Set());
    expect(rows.map((r) => r.type)).toEqual(['group', 'ref', 'line', 'line', 'group', 'ref', 'line', 'line']);
  });

  it("a colour header's quantity incl. allowance is the sum of its sizes rounded up, as its lines are", () => {
    // Black S = M = L = 7 at 5%: each size 7.35 -> 8, so 24; the colour's 21 rounded once would be 23.
    const black = { sizes: ['S', 'M', 'L'], colors: [{ name: 'Black', qty: 21 }], qtyMatrix: { Black: { S: 7, M: 7, L: 7 } } };
    const { lines: blackLines } = expandSelection({
      fabric: { id: 1, code: 'F1', name: 'Jersey' }, colorNames: ['Black'], panels: [{ id: 1, partName: 'Front' }],
      processes: [{ id: 1, processName: 'Print' }], allowancePct: 5, order: black, existingLines: [], lastLineNo: 0,
    });
    const header = buildGridRows(blackLines, black, 5, new Set())[0];
    expect(header.orderQtyAllow).toBe(24);
    expect(header.orderQtyAllow).toBe(Object.values(blackLines[0].sizes).reduce((s, c) => s + c.calculatedQty, 0));
  });
});
