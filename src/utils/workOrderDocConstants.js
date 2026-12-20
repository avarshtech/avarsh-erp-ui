/** Work Order Print and Trims Card (CR-WOP-001): mirrors erp-purchase production/workorderdoc. */

export const WO_DOCS_KEY = 'work-order-docs';
export const WO_DOCS_LIST_PATH = '/purchase-orders/work-order-docs/list';
export const WO_DOCS_SETTINGS_PATH = '/purchase-orders/work-order-docs/settings';
export const woDocsWorkspacePath = (workOrderId) => `/purchase-orders/work-order-docs/work-order/${workOrderId}`;

/** WoDocType */
export const WO_DOC_TYPE = { WOP: 'WORK_ORDER_PRINT', TC: 'TRIMS_CARD' };
export const WO_DOC_TYPE_LABEL = { WORK_ORDER_PRINT: 'Work Order Print', TRIMS_CARD: 'Trims Card' };
export const WO_DOC_TYPE_OPTIONS = Object.entries(WO_DOC_TYPE_LABEL).map(([value, label]) => ({ value, label }));

/** WoRevisionStatus */
export const WO_REV_STATUS = {
  DRAFT: 'DRAFT',
  UNDER_REVIEW: 'UNDER_REVIEW',
  APPROVED: 'APPROVED',
  ISSUED: 'ISSUED',
  SUPERSEDED: 'SUPERSEDED',
  CANCELLED: 'CANCELLED',
};
export const WO_REV_STATUS_LABEL = {
  DRAFT: 'Draft',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  ISSUED: 'Issued',
  SUPERSEDED: 'Superseded',
  CANCELLED: 'Cancelled',
};
export const getWoRevStatusLabel = (s) => WO_REV_STATUS_LABEL[s] || s;
export const WO_REV_STATUS_OPTIONS = Object.entries(WO_REV_STATUS_LABEL).map(([value, label]) => ({ value, label }));

/** WoRule.Severity */
export const WO_SEVERITY = { BLOCK: 'BLOCK', WARN: 'WARN', OFF: 'OFF' };
export const WO_SEVERITY_TAG = {
  BLOCK: { color: 'red', label: 'Blocks' },
  WARN: { color: 'gold', label: 'Warning' },
  OFF: { color: 'default', label: 'Off' },
};

/** Trims Card cell layouts (TC-05): cells per row. */
export const WO_CELL_LAYOUT_OPTIONS = [
  { value: 'LARGE', label: 'Large: 2 per row' },
  { value: 'STANDARD', label: 'Standard: 3 per row' },
  { value: 'COMPACT', label: 'Compact: 4 per row' },
];

/** The quantity trims and fabric are worked out on (WoDocSettings.quantityBasis). */
export const WO_QUANTITY_BASIS_OPTIONS = [
  { value: 'PRODUCTION', label: 'Production quantity' },
  { value: 'ORDER', label: 'Buyer order quantity' },
  { value: 'CUTTING', label: 'Cutting quantity' },
];

/** The CAD marker's wastage (Work Order cadWastageBasis). */
export const CAD_WASTAGE_BASIS_OPTIONS = [
  { value: 'INCLUDED', label: 'Included in CAD consumption' },
  { value: 'EXCLUDED', label: 'Excluded from CAD consumption' },
];

/** "Rev 00", "Rev 01" (REV-01). */
export const revLabel = (n) => (n === null || n === undefined ? '' : `Rev ${String(n).padStart(2, '0')}`);

/** The steps a revision can take from its status, before permissions are applied. */
export const nextSteps = (status, { checkStep, checked, acknowledged }) => {
  switch (status) {
    case WO_REV_STATUS.DRAFT: return ['submit'];
    case WO_REV_STATUS.UNDER_REVIEW:
      return checkStep && !checked ? ['check', 'reject', 'withdraw'] : ['approve', 'reject', 'withdraw'];
    case WO_REV_STATUS.APPROVED: return ['issue', 'reject', 'withdraw'];
    case WO_REV_STATUS.ISSUED: return acknowledged ? [] : ['acknowledge'];
    default: return [];
  }
};

/** The permission each step needs (reject: verify or approve). */
export const STEP_OPERATION = {
  submit: ['update'], check: ['verify'], approve: ['approve'], reject: ['verify', 'approve'],
  withdraw: ['update'], issue: ['update'], acknowledge: ['receive'],
};

export const STEP_LABEL = {
  submit: 'Submit for review', check: 'Mark checked', approve: 'Approve', reject: 'Return to draft',
  withdraw: 'Withdraw', issue: 'Issue to production', acknowledge: 'Acknowledge receipt',
};

/** Warnings that still need a reason, one per rule (a reason covers every line of its rule). */
export const warningsNeedingReason = (findings = []) => {
  const byRule = new Map();
  findings.filter((f) => f.severity === WO_SEVERITY.WARN).forEach((f) => {
    if (!byRule.has(f.rule)) byRule.set(f.rule, { rule: f.rule, messages: [], reason: f.reason || '' });
    byRule.get(f.rule).messages.push(f.message);
    if (f.reason) byRule.get(f.rule).reason = f.reason;
  });
  return [...byRule.values()];
};

export const countBySeverity = (findings = []) => findings.reduce((acc, f) => {
  acc[f.severity] = (acc[f.severity] || 0) + 1;
  return acc;
}, {});
