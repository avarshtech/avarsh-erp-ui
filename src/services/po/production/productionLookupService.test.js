// Node-only: the production stock lookup against a stubbed axios (finding B3) — a Cutting PO's size-colour rows go in
// the body of a POST, so each colour's fabric line is required for that colour's pieces; without rows it stays a GET.
//   npx vitest run src/services/po/production/productionLookupService.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('../../core/axiosInstance', () => ({ default: http }));

const { getStockByBom, getConsumptionComparison } = await import('./productionLookupService.js');

const ORDER = { id: 7, bomId: 31, orderNo: 'SG/26-27/1060' };

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
});

describe('getStockByBom', () => {
  test('without rows it reads the GET with the query as before', async () => {
    http.get.mockResolvedValue({ data: [{ key: 'A-0' }] });
    expect(await getStockByBom(ORDER, 'trim', { plannedQty: 100, branchId: 2 })).toEqual([{ key: 'A-0' }]);
    expect(http.post).not.toHaveBeenCalled();
    expect(http.get).toHaveBeenCalledWith('/production/stock-by-bom/31', {
      params: {
        kind: 'trim', plannedQty: 100, cadPerPc: undefined, orderNo: 'SG/26-27/1060',
        excludeType: undefined, excludePoId: undefined, branchId: 2,
      },
    });
  });

  test('with rows it POSTs the query and each row\'s colour, size and planned pieces only', async () => {
    http.post.mockResolvedValue({ data: [] });
    await getStockByBom(ORDER, 'fabric', {
      plannedQty: 1053, cadPerPc: 0.25, excludeType: 'CUTTING_PO', excludePoId: 9,
      rows: [{ color: 'Black', size: 'M', plannedQty: 421, ratePerPiece: 12, orderQty: 400 }],
    });
    expect(http.get).not.toHaveBeenCalled();
    expect(http.post).toHaveBeenCalledWith('/production/stock-by-bom/31', {
      kind: 'fabric', plannedQty: 1053, cadPerPc: 0.25, orderNo: 'SG/26-27/1060',
      excludeType: 'CUTTING_PO', excludePoId: 9, branchId: undefined,
      rows: [{ color: 'Black', size: 'M', plannedQty: 421 }],
    });
  });

  test("with rows it sends each fabric line's own CAD figure too, by BOM line only (U127)", async () => {
    http.post.mockResolvedValue({ data: [] });
    await getStockByBom(ORDER, 'fabric', {
      plannedQty: 1053, cadPerPc: 250,
      rows: [{ color: 'Black', size: 'M', plannedQty: 421 }],
      fabricCads: [{ bomLineId: 103, cadPerPc: 32, key: 'KNI-2' }],
    });
    expect(http.post).toHaveBeenCalledWith('/production/stock-by-bom/31', expect.objectContaining({
      cadPerPc: 250, fabricCads: [{ bomLineId: 103, cadPerPc: 32 }],
    }));
  });

  test('without fabricCads the body has no such field, as before', async () => {
    http.post.mockResolvedValue({ data: [] });
    await getStockByBom(ORDER, 'fabric', { rows: [] });
    expect(http.post.mock.calls[0][1]).not.toHaveProperty('fabricCads');
  });

  test('a PO with no BOM asks nothing', async () => {
    expect(await getStockByBom({ id: 1 }, 'fabric', { rows: [] })).toEqual([]);
    expect(http.get).not.toHaveBeenCalled();
    expect(http.post).not.toHaveBeenCalled();
  });
});

describe('getConsumptionComparison', () => {
  test('each row keeps the pieces the server figured it on, not the PO total', async () => {
    http.post.mockResolvedValue({
      data: [
        { key: 'KNI-0', itemId: 4, itemCode: 'KNI-SIN-001', variantCode: 'KNI-SIN-001-BLK', bomPerPc: 1, cadPerPc: 1,
          uomDivisor: 4, reqUom: 'KG', plannedQty: 421 },
        { key: 'RIB-1', itemId: 5, itemCode: 'RIB-001', bomPerPc: 0.1, cadPerPc: 0.1 },
      ],
    });
    const rows = await getConsumptionComparison(ORDER, 1, 1053, [{ color: 'Black', size: 'M', plannedQty: 421 }]);
    expect(rows.map((r) => r.plannedQty)).toEqual([421, 1053]);
    expect(rows[0]).toMatchObject({ itemId: 4, variantCode: 'KNI-SIN-001-BLK', uomDivisor: 4, reqUom: 'KG' });
  });

  test("each row keeps its BOM line, and the PO's stored figures go to the server (U127)", async () => {
    http.post.mockResolvedValue({ data: [{ key: 'RIB-1', bomLineId: 103, itemId: 4, bomPerPc: 30, cadPerPc: 32 }] });
    const rows = await getConsumptionComparison(ORDER, 250, 1053, [{ color: 'Black', size: 'M', plannedQty: 421 }],
      [{ bomLineId: 103, cadPerPc: 32 }]);
    expect(rows[0]).toMatchObject({ bomLineId: 103, cadPerPc: 32 });
    expect(http.post.mock.calls[0][1].fabricCads).toEqual([{ bomLineId: 103, cadPerPc: 32 }]);
  });
});
