import { describe, it, expect } from 'vitest';
import { loadFailureOf } from './useRequirementDocument';

const httpError = (status) => ({ response: { status } });

// A failed load offers Retry unless the server said the requirement cannot be had (U074).
describe('loadFailureOf', () => {
  it('is missing when the server says the requirement is not there or not yours', () => {
    expect(loadFailureOf('12', httpError(404))).toBe('missing');
    expect(loadFailureOf('12', httpError(403))).toBe('missing');
    expect(loadFailureOf('abc', httpError(400))).toBe('missing');
  });

  it('is failed, so Retry is offered, when there was no answer or a server error', () => {
    expect(loadFailureOf('12', { code: 'ECONNABORTED' })).toBe('failed'); // timeout: no response
    expect(loadFailureOf('12', httpError(500))).toBe('failed');
    expect(loadFailureOf('12', httpError(503))).toBe('failed');
    expect(loadFailureOf('12', httpError(408))).toBe('failed');
    expect(loadFailureOf('12', new Error('mock layer down'))).toBe('failed');
  });

  it('is always failed for a new requirement, which cannot be missing', () => {
    expect(loadFailureOf(undefined, httpError(404))).toBe('failed');
    expect(loadFailureOf(undefined, { code: 'ECONNABORTED' })).toBe('failed');
  });
});
