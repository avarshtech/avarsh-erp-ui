// Node-only: the templates REST client's usage read (Export Docs Phase 6) against a stubbed axios — its path,
// `silent`, and the counts per template revision as the server answers them.
//   npx vitest run src/services/expdoc/exportTemplateApi.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../core/axiosInstance.js', () => ({ default: http }));

const { getApiTemplateUsage } = await import('./exportTemplateApi.js');

beforeEach(() => {
  http.get.mockReset();
});

describe('template usage', () => {
  test('asks /export-docs/templates/usage and answers the counts per template revision as they are', async () => {
    const usage = { 31: { packingLists: 2, invoices: 1, stickerRuns: 4, total: 7 } };
    http.get.mockReturnValue(Promise.resolve({ data: usage }));
    expect(await getApiTemplateUsage()).toEqual(usage);
    expect(http.get).toHaveBeenLastCalledWith('/export-docs/templates/usage', { silent: false });
    await getApiTemplateUsage({ silent: true });
    expect(http.get).toHaveBeenLastCalledWith('/export-docs/templates/usage', { silent: true });
  });
});
