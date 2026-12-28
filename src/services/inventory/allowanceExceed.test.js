/**
 * The GRN allowance report: which receipts it reads and which it leaves out. The API is replaced by a
 * stub that serves the GRN list in pages, so this needs no browser and no backend.
 *
 * Since U238 the report is one call to GET /grns/allowance-exceptions. Today's API reads that path as
 * GET /grns/{id} and answers 400; the report then derives its rows from the GRN list, as before.
 *   npx vitest run src/services/inventory/allowanceExceed.test.js
 */
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { emitMessage } from '../../components/GlobalMessageEmitter';

const failure = (status, data) => Object.assign(new Error(`Request failed with status code ${status}`), {
  response: { status, data }, errorMessage: data.message,
});

// What today's API answers for GET /grns/allowance-exceptions: the word lands in GET /grns/{id}
const AS_OLD_ID = failure(400, {
  error: 'INVALID_PARAMETER', message: "Parameter 'id' must be a Integer but was 'allowance-exceptions'",
});

let grns = [];
let exceptions;
const requested = [];
const probes = [];
vi.mock('../core/axiosInstance', () => ({
  default: {
    get: vi.fn(async (url, { params, ...config }) => {
      if (url === '/grns/allowance-exceptions') {
        probes.push({ params, config });
        return { data: await exceptions() };
      }
      requested.push(params);
      const start = params.page * params.size;
      return { data: { content: grns.slice(start, start + params.size), totalElements: grns.length } };
    }),
  },
}));
vi.mock('../../components/GlobalMessageEmitter', () => ({ emitMessage: vi.fn() }));

const { getAllowanceExceedGRNs } = await import('./inventoryService');

const RANGE = { dateStart: '2026-10-01', dateEnd: '2026-10-31' };

// A trims receipt of 120 against a balance of 100 with a 5% allowance: 20% over, so it is flagged.
const overReceived = (id, status = 'QC_Pending') => ({
  id,
  grnNumber: `GRN-${id}`,
  grnType: 'Trims',
  status,
  lineItems: [{ poLineItemId: id, itemCode: 'BTN', balance: 100, receivingQty: 120, defaultAllowance: 5, cartons: [] }],
});

beforeEach(() => {
  grns = [];
  exceptions = async () => { throw AS_OLD_ID; };
  requested.length = 0;
  probes.length = 0;
  vi.mocked(emitMessage).mockClear();
});

describe('getAllowanceExceedGRNs on an API with GET /grns/allowance-exceptions (U238)', () => {
  const exception = {
    id: 7, grnNumber: 'GRN-T-0007', grnDate: '2026-10-10', type: 'Trims', status: 'QC_Pending', poId: 3,
    poNumber: 'PO-0003', supplier: 'YKK', buyerName: null, styleNumber: null,
    offendingLines: [{ poLineItemId: 31, itemCode: 'ZIP-5', balance: 100, receivedQty: 130, excessQty: 30,
      overPct: 30, allowedPct: 5, rate: 2, severity: 'high' }],
  };

  test('one call, with the range, sent silent; its rows in the screen shape; the GRN list is not read', async () => {
    exceptions = async () => [exception];
    const flagged = await getAllowanceExceedGRNs(RANGE);
    expect(probes).toEqual([{ params: RANGE, config: { silent: true } }]);
    expect(requested).toHaveLength(0);
    expect(flagged).toHaveLength(1);
    expect(flagged[0]).toMatchObject({ id: 7, type: 'Accessories', supplier: 'YKK' });
    expect(flagged[0].offendingLines[0]).toMatchObject({ lineKey: 'A-7-31', excessQty: 30, severity: 'high' });
  });

  test('any other failure is toasted and thrown, never answered from the GRN list', async () => {
    exceptions = async () => { throw failure(500, { message: 'Server error' }); };
    await expect(getAllowanceExceedGRNs(RANGE)).rejects.toThrow('500');
    expect(requested).toHaveLength(0);
    expect(emitMessage).toHaveBeenCalledWith('error', 'Server error');
  });
});

describe("getAllowanceExceedGRNs on today's API, derived from the GRN list", () => {
  test('the probe raises no toast, and a 404 falls back as the 400 does', async () => {
    grns = [overReceived(1)];
    expect((await getAllowanceExceedGRNs(RANGE)).map((g) => g.id)).toEqual([1]);
    exceptions = async () => { throw failure(404, { message: 'No endpoint' }); };
    expect((await getAllowanceExceedGRNs(RANGE)).map((g) => g.id)).toEqual([1]);
    expect(probes).toHaveLength(2);
    expect(emitMessage).not.toHaveBeenCalled();
  });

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
    expect(probes).toHaveLength(0);
  });
});
