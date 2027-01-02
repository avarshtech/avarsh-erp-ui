import { describe, expect, it } from 'vitest';
import { legacyHistoryOf } from './productionHistory';

const created = { action: 'CREATED', actor: '', at: '2026-06-01T09:00:00', comment: 'Document created.' };

describe('legacyHistoryOf (approval with no engine request)', () => {
  it('adds an Approved entry from approvedBy / approvedDate', () => {
    const history = legacyHistoryOf({ approvalHistory: [created], approvedBy: 'Rajan', approvedDate: '2026-06-02T10:00:00' });
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ action: 'APPROVE', actor: 'Rajan', at: '2026-06-02T10:00:00' });
  });

  it('places it before what happened after the approval', () => {
    const referBack = { action: 'REFER_BACK', actor: 'Asha', at: '2026-06-05T10:00:00', comment: 'Rate' };
    const history = legacyHistoryOf({ approvalHistory: [created, referBack], approvedBy: 'Rajan', approvedDate: '2026-06-03T10:00:00' });
    expect(history.map((h) => h.action)).toEqual(['CREATED', 'APPROVE', 'REFER_BACK']);
  });

  it('keeps the history as it is when it already has an approval or the PO was never approved', () => {
    const approve = { action: 'APPROVE', actor: 'Rajan', at: '2026-06-02T10:00:00', comment: '' };
    expect(legacyHistoryOf({ approvalHistory: [created, approve], approvedBy: 'Rajan', approvedDate: '2026-06-02T10:00:00' }))
      .toEqual([created, approve]);
    expect(legacyHistoryOf({ approvalHistory: [created] })).toEqual([created]);
    expect(legacyHistoryOf({})).toEqual([]);
    expect(legacyHistoryOf(null)).toEqual([]);
  });
});
