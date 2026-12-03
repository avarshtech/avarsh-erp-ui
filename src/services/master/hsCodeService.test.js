// Node-only: the HS code master's REST client (Export Docs Phase 7) against a stubbed axios — the search's path and
// parameters, the writes' bodies, `silent`, and a refusal carrying the backend's text and code.
//   npx vitest run src/services/master/hsCodeService.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));

vi.mock('../core/axiosInstance.js', () => ({ default: http }));

const hs = await import('./hsCodeService.js');

const answer = (data) => Promise.resolve({ data });
const CODE = {
  id: 7, code: '61051000', description: 'Shirts, knitted or crocheted, of cotton', active: true, version: 0,
};

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
  http.put.mockReset();
});

describe('searching the master', () => {
  test('asks for the active codes matching the search, trimmed; a blank search is not sent', async () => {
    http.get.mockReturnValue(answer([CODE]));
    expect(await hs.searchHsCodes({ search: ' 6105 ' })).toEqual([CODE]);
    expect(http.get).toHaveBeenLastCalledWith('/hs-codes', { params: { search: '6105' }, silent: false });

    await hs.searchHsCodes({ search: '  ' });
    expect(http.get).toHaveBeenLastCalledWith('/hs-codes', { params: {}, silent: false });
  });

  test('Master Data asks for retired codes too; a picker asks silently', async () => {
    http.get.mockReturnValue(answer([]));
    await hs.searchHsCodes({ includeRetired: true });
    expect(http.get).toHaveBeenLastCalledWith('/hs-codes', { params: { includeRetired: true }, silent: false });

    await hs.searchHsCodes({ search: 'shirt' }, { silent: true });
    expect(http.get).toHaveBeenLastCalledWith('/hs-codes', { params: { search: 'shirt' }, silent: true });
  });

  test('an empty answer reads as no codes', async () => {
    http.get.mockReturnValue(answer(null));
    expect(await hs.searchHsCodes()).toEqual([]);
  });
});

describe('keeping the master', () => {
  test('adds a code, trimmed, with its description; a blank description is sent as none', async () => {
    http.post.mockReturnValue(answer(CODE));
    expect(await hs.createHsCode({ code: ' 61051000 ', description: 'Shirts, knitted or crocheted, of cotton' }))
      .toEqual(CODE);
    expect(http.post).toHaveBeenLastCalledWith('/hs-codes', {
      code: '61051000', description: 'Shirts, knitted or crocheted, of cotton',
    });

    await hs.createHsCode({ code: '61059000', description: ' ' });
    expect(http.post).toHaveBeenLastCalledWith('/hs-codes', { code: '61059000', description: null });
  });

  test('retires a code at the version it was read', async () => {
    http.put.mockReturnValue(answer({ ...CODE, active: false, version: 1 }));
    expect(await hs.updateHsCode(7, { description: CODE.description, active: false, version: 0 }))
      .toMatchObject({ active: false, version: 1 });
    expect(http.put).toHaveBeenLastCalledWith('/hs-codes/7', {
      description: CODE.description, active: false, version: 0,
    });
  });

  test('a refusal carries the backend\'s text and code', async () => {
    const refusal = Object.assign(new Error('Request failed with status code 409'), {
      errorMessage: 'HS code 61051000 is in the master already.',
      response: { data: { error: 'CONFLICT' } },
    });
    http.post.mockReturnValue(Promise.reject(refusal));
    await expect(hs.createHsCode({ code: '61051000' })).rejects.toMatchObject({
      message: 'HS code 61051000 is in the master already.', code: 'CONFLICT',
    });
  });
});
