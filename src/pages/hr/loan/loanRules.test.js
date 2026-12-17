import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import { instalmentsFor, emiError, startDateError, instalmentsError } from './loanRules';

describe('instalmentsFor', () => {
  it('rounds a part instalment up', () => {
    expect(instalmentsFor(10000, 3000)).toBe(4);
    expect(instalmentsFor(12000, 1000)).toBe(12);
  });

  it('counts in paise, so decimal amounts do not gain an instalment', () => {
    expect(instalmentsFor(1.1, 0.1)).toBe(11);
    expect(instalmentsFor(10000, 3333.33)).toBe(4);
  });

  it('is null until both values are entered', () => {
    expect(instalmentsFor(null, 1000)).toBeNull();
    expect(instalmentsFor(10000, undefined)).toBeNull();
    expect(instalmentsFor(10000, 0)).toBeNull();
  });
});

describe('emiError', () => {
  it('refuses an EMI above the loan amount', () => {
    expect(emiError(10000, 15000)).toMatch(/cannot be more than the loan amount/);
  });

  it('allows an EMI equal to or below the amount', () => {
    expect(emiError(10000, 10000)).toBeNull();
    expect(emiError(10000, 999)).toBeNull();
  });

  it('says nothing while a value is missing', () => {
    expect(emiError(undefined, 15000)).toBeNull();
  });
});

describe('startDateError', () => {
  it('refuses an EMI start before the loan date', () => {
    expect(startDateError(dayjs('2026-05-10'), dayjs('2026-05-09'))).toMatch(/before the loan date/);
  });

  it('allows the same day or later, ignoring the time of day', () => {
    expect(startDateError(dayjs('2026-05-10T15:00'), dayjs('2026-05-10T09:00'))).toBeNull();
    expect(startDateError('2026-05-10', '2026-06-01')).toBeNull();
  });

  it('says nothing while a date is missing', () => {
    expect(startDateError(null, dayjs('2026-05-09'))).toBeNull();
  });
});

describe('instalmentsError', () => {
  it('names the count the amount and EMI imply', () => {
    expect(instalmentsError(10000, 1000, 12)).toBe('At this EMI the loan is repaid in 10 instalments');
    expect(instalmentsError(1000, 1000, 2)).toBe('At this EMI the loan is repaid in 1 instalment');
  });

  it('accepts the matching count', () => {
    expect(instalmentsError(10000, 3000, 4)).toBeNull();
  });

  it('asks for a larger EMI when the count would pass the limit', () => {
    expect(instalmentsError(100000, 500, 120)).toMatch(/200 instalments, more than the 120 allowed/);
  });

  it('leaves an EMI above the amount to the EMI field', () => {
    expect(instalmentsError(10000, 15000, 12)).toBeNull();
  });

  it('says nothing while a value is missing', () => {
    expect(instalmentsError(10000, null, 12)).toBeNull();
    expect(instalmentsError(10000, 1000, null)).toBeNull();
  });
});
