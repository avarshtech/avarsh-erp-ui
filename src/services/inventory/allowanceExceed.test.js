/**
 * The GRN allowance report: which receipts it reads and which it leaves out. The API is replaced by a
 * stub that serves the GRN list in pages, so this needs no browser and no backend.
 *   npx vitest run src/services/inventory/allowanceExceed.test.js
 */
import { describe, test, expect, vi, beforeEach } from 'vitest';

let grns = [];
const requested = [];
vi.mock('../core/axiosInstance', () => ({
  default: {
    get: vi.fn(async (url, { params }) => {
      requested.push(params);
      const start = params.page * params.size;
      return { data: { content: grns.slice(start, start + params.size), totalElements: grns.length } };
    }),
  },
}));

const { getAllowanceExceedGRNs } = await import('./inventoryService');

// A trims receipt of 120 against a balance of 100 with a 5% allowance: 20% over, so it is flagged.
const overReceived = (id, status = 'QC_Pending') => ({
  id,
  grnNumber: `GRN-${id}`,
  grnType: 'Trims',
  status,
  lineItems: [{ poLineItemId: id, itemCode: 'BTN', balance: 100, receivingQty: 120, defaultAllowance: 5, cartons: [] }],
});

beforeEach(() => { grns = []; requested.length = 0; });

describe('getAllowanceExceedGRNs', () => {
  test('reads every page of the range, not only the newest 100 GRNs', async () => {
    grns = Array.from({ length: 140 }, (_, i) => overReceived(i + 1));
    const flagged = await getAllowanceExceedGRNs({ dateStart: '2026-10-01', dateEnd: '2026-10-31' });
    expect(requested.map((p) => p.page)).toEqual([0, 1]);
    expect(flagged).toHaveLength(140);
    expect(flagged.map((g) => g.id)).toContain(140);
  });

  test('leaves out Draft, Reversed and Cancelled receipts', async () => {
    grns = [overReceived(1), overReceived(2, 'Draft'), overReceived(3, 'Reversed'), overReceived(4, 'Cancelled'), overReceived(5, 'Closed')];
    const flagged = await getAllowanceExceedGRNs({ dateStart: '2026-10-01', dateEnd: '2026-10-31' });
    expect(flagged.map((g) => g.id)).toEqual([1, 5]);
  });

  test('a fabric receipt is reported as Fabric and checked by its rolls', async () => {
    // Two rolls of 60 against a balance of 100 with a 5% allowance: 20% over.
    const roll = { itemCode: 'FAB', balance: 100, defaultAllowance: 5, receivingQty: 60 };
    grns = [
      { id: 7, grnNumber: 'GRN-7', grnType: 'Fabric', status: 'QC_Pending', lineItems: [{ poLineItemId: 7, receivingQty: 120, rolls: [roll, roll] }] },
      overReceived(8),
    ];
    const flagged = await getAllowanceExceedGRNs({ dateStart: '2026-10-01', dateEnd: '2026-10-31' });
    expect(flagged.map((g) => [g.id, g.type])).toEqual([[7, 'Fabric'], [8, 'Accessories']]);
    expect(flagged[0].offendingLines).toMatchObject([{ type: 'Fabric', itemCode: 'FAB', receivedQty: 120, excessQty: 20 }]);
  });

  test('asks for nothing without a full range', async () => {
    expect(await getAllowanceExceedGRNs({ dateStart: '2026-10-01' })).toEqual([]);
    expect(requested).toHaveLength(0);
  });
});
