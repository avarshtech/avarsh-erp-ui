import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { filterParam, readFilterParam } from './useServerList';

describe('filterParam (a list filter in the URL)', () => {
  it('leaves a filter at its starting value out of the address', () => {
    expect(filterParam(undefined, undefined)).toBeNull();
    expect(filterParam('OPEN', 'OPEN')).toBeNull();
    expect(filterParam(['OPEN'], ['OPEN'], 'array')).toBeNull();
    expect(filterParam(null, null, 'dateRange')).toBeNull();
  });

  it('writes a chosen value', () => {
    expect(filterParam('DRAFT', undefined)).toBe('DRAFT');
    expect(filterParam('DRAFT', 'OPEN')).toBe('DRAFT');
    expect(filterParam(['OPEN', 'DRAFT'], ['OPEN'], 'array')).toBe('OPEN~DRAFT');
    expect(filterParam(12, undefined, 'number')).toBe('12');
    expect(filterParam([dayjs('2026-01-01'), dayjs('2026-01-31')], null, 'dateRange')).toBe('2026-01-01~2026-01-31');
  });

  it('keeps a filter cleared from a non-empty starting value as an empty parameter', () => {
    expect(filterParam(undefined, 'OPEN')).toBe('');
    expect(filterParam([], ['OPEN'], 'array')).toBe('');
  });
});

describe('readFilterParam (back from the URL)', () => {
  it('reads an empty parameter as the cleared value of its type', () => {
    expect(readFilterParam('')).toBeUndefined();
    expect(readFilterParam('', 'array')).toEqual([]);
    expect(readFilterParam('', 'dateRange')).toBeNull();
    expect(readFilterParam('', 'number')).toBeUndefined();
  });

  it('reads values as before', () => {
    expect(readFilterParam('DRAFT')).toBe('DRAFT');
    expect(readFilterParam('OPEN~DRAFT', 'array')).toEqual(['OPEN', 'DRAFT']);
    expect(readFilterParam('12', 'number')).toBe(12);
    expect(readFilterParam('x', 'number')).toBeUndefined();
    const [from, to] = readFilterParam('2026-01-01~2026-01-31', 'dateRange');
    expect(from.format('YYYY-MM-DD')).toBe('2026-01-01');
    expect(to.format('YYYY-MM-DD')).toBe('2026-01-31');
  });
});
