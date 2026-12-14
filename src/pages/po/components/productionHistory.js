/**
 * The legacy approval timeline of a production PO: the record's own history, plus an Approved entry from
 * approvedBy / approvedDate when the history has none. An approval with no engine request behind it (no
 * approval flow configured) writes no history entry, so without this the view showed no approver or date
 * (U152). The entry is placed in date order, before anything that happened after the approval.
 */
export const legacyHistoryOf = (record) => {
  const history = record?.approvalHistory || [];
  if (!record?.approvedDate || history.some((h) => h.action === 'APPROVE')) return history;
  const approved = { action: 'APPROVE', actor: record.approvedBy || '', at: record.approvedDate, comment: '' };
  const approvedAt = new Date(record.approvedDate).getTime();
  const later = history.findIndex((h) => h.at && new Date(h.at).getTime() > approvedAt);
  if (later < 0) return [...history, approved];
  return [...history.slice(0, later), approved, ...history.slice(later)];
};
