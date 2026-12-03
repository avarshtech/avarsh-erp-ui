// Node-only: the Export Docs dashboard card's REST client against a stubbed axios — its path, `silent`,
// the tiles and totals passed through, the rows' date-times stamped, and an empty answer read as empty blocks.
//   npx vitest run src/services/expdoc/expDocDashboardApi.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../core/axiosInstance.js', () => ({ default: http }));

const { getApiExpDocDashboard } = await import('./expDocDashboardApi.js');

const answer = (data) => Promise.resolve({ data });

beforeEach(() => {
  http.get.mockReset();
});

describe('the Export Docs dashboard card', () => {
  test('asks /dashboard/export-docs, with the global toast unless told to stay silent', async () => {
    http.get.mockReturnValue(answer({}));
    await getApiExpDocDashboard();
    expect(http.get).toHaveBeenLastCalledWith('/dashboard/export-docs', { silent: false });
    await getApiExpDocDashboard({ silent: true });
    expect(http.get).toHaveBeenLastCalledWith('/dashboard/export-docs', { silent: true });
  });

  test('keeps the tiles and totals, and stamps the rows\' date-times; an ETD stays a date', async () => {
    http.get.mockReturnValue(answer({
      draftDocuments: 3,
      shipmentsAtRisk: 1,
      readiness: {
        total: 14,
        rows: [{ shipmentNo: 'SHP/26-27/1004', etd: '2026-12-05', daysToEtd: 2, readinessPct: 75, atRisk: true }],
      },
      pending: {
        total: 3,
        rows: [{ docType: 'PACKING_LIST', docNo: 'PKL/26-27/1003', waitingOn: 'Asha Raman', updatedAt: '2026-12-01T09:30:00' }],
      },
    }));
    const card = await getApiExpDocDashboard();
    expect(card.draftDocuments).toBe(3);
    expect(card.shipmentsAtRisk).toBe(1);
    expect(card.readiness).toEqual({
      total: 14,
      rows: [{ shipmentNo: 'SHP/26-27/1004', etd: '2026-12-05', daysToEtd: 2, readinessPct: 75, atRisk: true }],
    });
    expect(card.pending.total).toBe(3);
    expect(card.pending.rows[0].updatedAt).toBe('2026-12-01 09:30');
  });

  test('an empty answer is read as empty blocks', async () => {
    http.get.mockReturnValue(answer(null));
    const card = await getApiExpDocDashboard();
    expect(card.readiness).toEqual({ rows: [] });
    expect(card.pending).toEqual({ rows: [] });
  });
});
