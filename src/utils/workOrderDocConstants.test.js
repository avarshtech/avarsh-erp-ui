import { describe, expect, test } from 'vitest';
import { countBySeverity, nextSteps, revLabel, warningsNeedingReason } from './workOrderDocConstants';

describe('work order document helpers', () => {
  test('revisions print as Rev 00, Rev 01', () => {
    expect(revLabel(0)).toBe('Rev 00');
    expect(revLabel(12)).toBe('Rev 12');
    expect(revLabel(null)).toBe('');
  });

  test('the steps follow the sign-off chain, with the check step only when it is on and not yet done', () => {
    expect(nextSteps('DRAFT', {})).toEqual(['submit']);
    expect(nextSteps('UNDER_REVIEW', { checkStep: true, checked: false })).toEqual(['check', 'reject', 'withdraw']);
    expect(nextSteps('UNDER_REVIEW', { checkStep: true, checked: true })).toEqual(['approve', 'reject', 'withdraw']);
    expect(nextSteps('UNDER_REVIEW', { checkStep: false })).toEqual(['approve', 'reject', 'withdraw']);
    expect(nextSteps('APPROVED', {})).toEqual(['issue', 'reject', 'withdraw']);
    expect(nextSteps('ISSUED', {})).toEqual(['acknowledge']);
    expect(nextSteps('ISSUED', { acknowledged: true })).toEqual([]);
    expect(nextSteps('SUPERSEDED', {})).toEqual([]);
  });

  test('warnings group by rule, keeping a reason already given', () => {
    const findings = [
      { rule: 'VAL-20', severity: 'WARN', message: 'Carton has no PO' },
      { rule: 'VAL-20', severity: 'WARN', message: 'Poly bag has no PO', reason: 'Buying this week' },
      { rule: 'VAL-01', severity: 'BLOCK', message: 'No BOM' },
    ];
    expect(warningsNeedingReason(findings)).toEqual([
      { rule: 'VAL-20', messages: ['Carton has no PO', 'Poly bag has no PO'], reason: 'Buying this week' },
    ]);
    expect(countBySeverity(findings)).toEqual({ WARN: 2, BLOCK: 1 });
  });
});
