// Editable production grids key their rows by a client key, not the array index (U280).
//   npx vitest run src/pages/production/shared/rowKeys.test.js
import { describe, test, expect } from 'vitest';
import { ROW_KEY, withRowKey, withRowKeys, rowKeyOf, withoutRowKeys } from './rowKeys';

describe('grid row keys', () => {
  test('each new row gets its own key', () => {
    const a = withRowKey({ qty: 1 });
    const b = withRowKey({ qty: 1 });
    expect(rowKeyOf(a)).toBeTruthy();
    expect(rowKeyOf(a)).not.toBe(rowKeyOf(b));
  });

  test('a keyed row keeps its key, through withRowKey and through an edit', () => {
    const row = withRowKey({ qty: 1 });
    expect(withRowKey(row)).toBe(row);
    expect(rowKeyOf({ ...row, qty: 2 })).toBe(rowKeyOf(row));
  });

  test('deleting a row leaves the other rows their keys', () => {
    const rows = withRowKeys([{ n: 1 }, { n: 2 }, { n: 3 }]);
    const third = rowKeyOf(rows[2]);
    const after = rows.filter((_, i) => i !== 1);
    expect(rowKeyOf(after[1])).toBe(third);
  });

  test('a missing list is an empty one', () => {
    expect(withRowKeys(undefined)).toEqual([]);
    expect(withoutRowKeys(null)).toEqual([]);
  });

  test('the payload carries no client key and leaves the row otherwise as it was', () => {
    const rows = withRowKeys([{ id: 7, qty: 1 }, { qty: 2 }]);
    const sent = withoutRowKeys(rows);
    expect(sent).toEqual([{ id: 7, qty: 1 }, { qty: 2 }]);
    expect(sent.some((r) => ROW_KEY in r)).toBe(false);
  });
});
