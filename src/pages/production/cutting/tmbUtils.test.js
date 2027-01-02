// Node-only: the TMB gate on bundling, per lay.
//   npx vitest run src/pages/production/cutting/tmbUtils.test.js
import { describe, test, expect } from 'vitest';
import { laysAwaitingTmb } from './tmbUtils';

const lays = [{ layAuditId: 1, layRef: 'L1' }, { layAuditId: 2, layRef: 'L2' }, { layAuditId: 3, layRef: 'L3' }];

describe('laysAwaitingTmb', () => {
  test('a lay with no check holds bundling, even when another lay of the Cut PO passed', () => {
    const checks = [{ id: 10, layAuditId: 1, status: 'PASSED' }];
    expect(laysAwaitingTmb(lays, checks).map((l) => l.layRef)).toEqual(['L2', 'L3']);
  });

  test("a lay's newest check decides: a re-check that passed clears an earlier failure", () => {
    const checks = [
      { id: 10, layAuditId: 1, status: 'FAILED' }, { id: 14, layAuditId: 1, status: 'PASSED' },
      { id: 11, layAuditId: 2, status: 'PASSED' }, { id: 15, layAuditId: 2, status: 'PENDING' },
      { id: 12, layAuditId: 3, status: 'PASSED' },
    ];
    expect(laysAwaitingTmb(lays, checks).map((l) => l.layRef)).toEqual(['L2']);
  });

  test('nothing holds a Cut PO whose every lay passed, or one with no lays reported', () => {
    const checks = lays.map((l, i) => ({ id: i + 1, layAuditId: l.layAuditId, status: 'PASSED' }));
    expect(laysAwaitingTmb(lays, checks)).toEqual([]);
    expect(laysAwaitingTmb([], [])).toEqual([]);
  });
});
