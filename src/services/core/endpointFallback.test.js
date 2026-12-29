/**
 * Calls to an endpoint today's API may not have (UI audit, UB06): what counts as "no such endpoint", and that any
 * other failure still reaches the user.
 *   npx vitest run src/services/core/endpointFallback.test.js
 */
import { beforeEach, describe, test, expect, vi } from 'vitest';
import { emitMessage } from '../../components/GlobalMessageEmitter';
import { isMissingEndpoint, pageOfRows, withEndpointFallback } from './endpointFallback';

vi.mock('../../components/GlobalMessageEmitter', () => ({ emitMessage: vi.fn() }));

const failure = (status, data, errorMessage = data?.message) =>
  Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data }, errorMessage });

describe('isMissingEndpoint', () => {
  test('a path or a method the API does not map', () => {
    expect(isMissingEndpoint(failure(404, { message: 'No endpoint GET /api/v1/cutting/bundles/search' }))).toBe(true);
    expect(isMissingEndpoint(failure(405, { message: "Request method 'GET' is not supported" }))).toBe(true);
  });

  test("the path's last word read as the {id} of an older route", () => {
    const asId = failure(400, {
      error: 'INVALID_PARAMETER', message: "Parameter 'id' must be a Integer but was 'allowance-exceptions'",
    });
    expect(isMissingEndpoint(asId, 'allowance-exceptions')).toBe(true);
    expect(isMissingEndpoint(asId)).toBe(false);
    expect(isMissingEndpoint(asId, 'search')).toBe(false);
  });

  test('a real refusal of the endpoint is not taken for a missing one', () => {
    expect(isMissingEndpoint(failure(400, { error: 'MISSING_PARAMETER', message: "'dateStart' is missing" }),
      'allowance-exceptions')).toBe(false);
    expect(isMissingEndpoint(failure(403, { message: 'Access denied' }))).toBe(false);
    expect(isMissingEndpoint(failure(500, { message: 'boom' }))).toBe(false);
    expect(isMissingEndpoint(new Error('Network Error'))).toBe(false);
  });
});

describe('withEndpointFallback', () => {
  beforeEach(() => vi.mocked(emitMessage).mockClear());

  test("the probe's answer, the probe sent silent", async () => {
    const probe = vi.fn(async () => 'new');
    const fallback = vi.fn(async () => 'old');
    await expect(withEndpointFallback(probe, fallback, 'search')).resolves.toBe('new');
    expect(probe).toHaveBeenCalledWith({ silent: true });
    expect(fallback).not.toHaveBeenCalled();
  });

  test("today's behaviour, with no toast, when the API has no such endpoint", async () => {
    const probe = vi.fn(async () => { throw failure(404, { message: 'No endpoint' }); });
    await expect(withEndpointFallback(probe, async () => 'old', 'search')).resolves.toBe('old');
    expect(emitMessage).not.toHaveBeenCalled();
  });

  test('any other failure is toasted as the interceptor would have, and thrown', async () => {
    const boom = failure(500, { message: 'Server error' });
    const fallback = vi.fn();
    await expect(withEndpointFallback(async () => { throw boom; }, fallback, 'search')).rejects.toBe(boom);
    expect(emitMessage).toHaveBeenCalledWith('error', 'Server error');
    expect(fallback).not.toHaveBeenCalled();
  });

  test('an expired session is not toasted (the interceptor never toasts a 401)', async () => {
    const expired = failure(401, { message: 'Session expired' });
    await expect(withEndpointFallback(async () => { throw expired; }, vi.fn(), 'search')).rejects.toBe(expired);
    expect(emitMessage).not.toHaveBeenCalled();
  });
});

describe('pageOfRows', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'];

  test('a 1-based page of the rows, in their order, with the full count', () => {
    expect(pageOfRows(rows, 1, 2)).toEqual({ content: ['a', 'b'], totalElements: 5 });
    expect(pageOfRows(rows, 3, 2)).toEqual({ content: ['e'], totalElements: 5 });
  });

  test('a page past the end is empty (useServerList then steps back); no rows is no page', () => {
    expect(pageOfRows(rows, 4, 2)).toEqual({ content: [], totalElements: 5 });
    expect(pageOfRows(null, 1, 12)).toEqual({ content: [], totalElements: 0 });
  });

  test('a page below 1 is the first', () => {
    expect(pageOfRows(rows, 0, 2).content).toEqual(['a', 'b']);
  });
});
