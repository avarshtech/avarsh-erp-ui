// Node-only: how many documents use a template, as the template screens show it (Export Docs Phase 6) — the
// server's count per revision, tenant-wide and at every status, read quietly beside the templates; none for a
// template the count does not name or when it cannot be read; never asked for a document's layout snapshot.
//   npx vitest run src/services/expdoc/expDocTemplateStore.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const api = vi.hoisted(() => ({
  listApiTemplates: vi.fn(),
  getApiTemplate: vi.fn(),
  getApiTemplateUsage: vi.fn(),
  createApiTemplate: vi.fn(),
  createApiTemplateBatch: vi.fn(),
  updateApiTemplate: vi.fn(),
  cloneApiTemplate: vi.fn(),
  reviseApiTemplate: vi.fn(),
  publishApiTemplate: vi.fn(),
  retireApiTemplate: vi.fn(),
  deleteApiTemplate: vi.fn(),
}));

vi.mock('./exportTemplateApi.js', () => api);
vi.mock('../core/fileService.js', () => ({ uploadFile: vi.fn() }));
vi.mock('./expDocMockSamples.js', () => ({ getTemplateSample: vi.fn() }));

const store = await import('./expDocTemplateStore.js');

const NONE = {
  packingLists: 0, invoices: 0, stickerRuns: 0, total: 0,
};
const template = (id, status = 'ACTIVE', extra = {}) => ({
  id, templateCode: `JOMO-PL-${id}`, version: 1, lockVersion: 2, status, docType: 'PACKING_LIST', ...extra,
});

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  store.invalidateTemplateCache();
  api.getApiTemplateUsage.mockResolvedValue({ 31: { packingLists: 2, invoices: 0, stickerRuns: 1, total: 3 } });
});

describe('the register', () => {
  test('each template carries the server\'s count; one the count does not name is used by no document', async () => {
    api.listApiTemplates.mockResolvedValue([template(31), template(32)]);
    const rows = await store.listAllTemplates({ force: true });
    expect(rows.map((t) => [t.id, t.usage])).toEqual([
      [31, { packingLists: 2, invoices: 0, stickerRuns: 1, total: 3 }],
      [32, NONE],
    ]);
    expect(api.getApiTemplateUsage).toHaveBeenCalledWith({ silent: true });
  });

  test('a count that cannot be read shows none, and the templates still list', async () => {
    api.listApiTemplates.mockResolvedValue([template(31)]);
    api.getApiTemplateUsage.mockRejectedValue(new Error('Request failed with status code 403'));
    const rows = await store.listAllTemplates({ force: true });
    expect(rows).toEqual([expect.objectContaining({ id: 31, usage: NONE, canRetire: true })]);
  });
});

describe('one template', () => {
  test('its page shows how many documents use it', async () => {
    api.getApiTemplate.mockResolvedValue(template(31));
    expect((await store.getTemplate(31)).usage.total).toBe(3);
  });

  test('a document\'s layout snapshot and a comparison never ask for the count', async () => {
    api.getApiTemplate.mockImplementation((id) => Promise.resolve(template(id)));
    await store.readTemplate(31);
    await store.compareTemplates(31, 32);
    expect(api.getApiTemplateUsage).not.toHaveBeenCalled();
  });

  test('a standard layout is used by no document it counts, and asks nothing', async () => {
    const standard = await store.getTemplate('SYSTEM-PACKING_LIST');
    expect(standard).toMatchObject({ isSystem: true, usage: { total: 0 }, editable: false });
    expect(api.getApiTemplate).not.toHaveBeenCalled();
    expect(api.getApiTemplateUsage).not.toHaveBeenCalled();
  });
});

describe('a write', () => {
  test('on a saved template reads its use again', async () => {
    api.retireApiTemplate.mockResolvedValue(template(31, 'RETIRED'));
    const retired = await store.retireTemplate(template(31), 'Superseded by the buyer');
    expect(api.retireApiTemplate).toHaveBeenCalledWith(31, { version: 2, reason: 'Superseded by the buyer' });
    expect(retired).toMatchObject({ status: 'RETIRED', usage: { total: 3 }, canRetire: false });
  });

  test('that makes a new template asks nothing: no document uses it yet', async () => {
    api.createApiTemplate.mockResolvedValue(template(40, 'DRAFT'));
    api.reviseApiTemplate.mockResolvedValue(template(41, 'DRAFT'));
    expect((await store.createTemplate(template(null, 'DRAFT'))).usage).toEqual(NONE);
    expect((await store.newTemplateVersion(template(31))).usage).toEqual(NONE);
    expect(api.getApiTemplateUsage).not.toHaveBeenCalled();
  });
});
