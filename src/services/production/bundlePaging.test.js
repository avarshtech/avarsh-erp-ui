/**
 * The Bundling tab's bundle list (U271): a page from GET /cutting/bundles/search, or, on an API without it, the full
 * GET /cutting/bundles paged here as the tab did.
 *   npx vitest run src/services/production/bundlePaging.test.js
 */
import { beforeEach, describe, test, expect, vi } from 'vitest';
import axiosInstance from '../core/axiosInstance';
import { emitMessage } from '../../components/GlobalMessageEmitter';
import { bundlePager } from './cuttingApi';

vi.mock('../core/axiosInstance', () => ({ default: { get: vi.fn() } }));
vi.mock('../../components/GlobalMessageEmitter', () => ({ emitMessage: vi.fn() }));

const bundle = (id, cuttingPoId, bundleNo) => ({ id, cuttingPoId, bundleNo, size: 'M', qty: 10, status: 'BUNDLED' });
const ALL = [bundle(11, 1, 1), bundle(12, 1, 2), bundle(13, 1, 3), bundle(21, 2, 1), bundle(22, 2, 2)];

const notFound = Object.assign(new Error('Request failed with status code 404'), {
  response: { status: 404, data: { message: 'No endpoint GET /api/v1/cutting/bundles/search' } },
  errorMessage: 'No endpoint GET /api/v1/cutting/bundles/search',
});

describe('bundlePager', () => {
  let pageBundles;
  beforeEach(() => {
    pageBundles = bundlePager().page;
    vi.mocked(axiosInstance.get).mockReset();
    vi.mocked(emitMessage).mockClear();
  });

  test('a server page: the 1-based page sent 0-based, silent; the content and total as the server sends them', async () => {
    vi.mocked(axiosInstance.get).mockResolvedValue({
      data: { content: ALL.slice(0, 2), pageNumber: 0, pageSize: 2, totalElements: 5, totalPages: 3, last: false },
    });
    await expect(pageBundles({ page: 1, size: 2 })).resolves.toEqual({ content: ALL.slice(0, 2), totalElements: 5 });
    expect(axiosInstance.get).toHaveBeenCalledTimes(1);
    expect(axiosInstance.get).toHaveBeenCalledWith('/cutting/bundles/search', { params: { page: 0, size: 2 }, silent: true });
  });

  test("today's API: the full list, paged here in its order, with no toast", async () => {
    vi.mocked(axiosInstance.get).mockImplementation(async (url) => {
      if (url === '/cutting/bundles/search') throw notFound;
      if (url === '/cutting/bundles') return { data: ALL };
      throw new Error(`unexpected ${url}`);
    });
    const page = await pageBundles({ page: 2, size: 2 });
    expect(page).toEqual({ content: [bundle(13, 1, 3), bundle(21, 2, 1)], totalElements: 5 });
    expect(vi.mocked(axiosInstance.get).mock.calls.map(([url]) => url)).toEqual(['/cutting/bundles/search', '/cutting/bundles']);
    expect(emitMessage).not.toHaveBeenCalled();
  });

  test("today's API: a page change reuses the list and stops asking for the search; forget() reads it again", async () => {
    vi.mocked(axiosInstance.get).mockImplementation(async (url) => {
      if (url === '/cutting/bundles/search') throw notFound;
      if (url === '/cutting/bundles') return { data: ALL };
      throw new Error(`unexpected ${url}`);
    });
    const pager = bundlePager();
    await pager.page({ page: 1, size: 2 });
    await expect(pager.page({ page: 3, size: 2 })).resolves.toEqual({ content: [bundle(22, 2, 2)], totalElements: 5 });
    expect(vi.mocked(axiosInstance.get).mock.calls.map(([url]) => url)).toEqual(['/cutting/bundles/search', '/cutting/bundles']);
    pager.forget();
    await pager.page({ page: 1, size: 2 });
    expect(vi.mocked(axiosInstance.get).mock.calls.map(([url]) => url))
      .toEqual(['/cutting/bundles/search', '/cutting/bundles', '/cutting/bundles']);
  });

  test('a server failure is toasted and thrown, not hidden behind the full list', async () => {
    vi.mocked(axiosInstance.get).mockRejectedValue(Object.assign(new Error('Request failed with status code 500'), {
      response: { status: 500, data: { message: 'Server error' } }, errorMessage: 'Server error',
    }));
    await expect(pageBundles({ page: 1, size: 12 })).rejects.toThrow('500');
    expect(axiosInstance.get).toHaveBeenCalledTimes(1);
    expect(emitMessage).toHaveBeenCalledWith('error', 'Server error');
  });
});
