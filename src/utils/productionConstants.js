/**
 * Production PO Constants
 * Shared across Cutting PO, Work Order (Sewing PO) and Finishing PO.
 * Status machine (PRD §7.1): DRAFT → PENDING_APPROVAL → APPROVED → CANCELLED,
 * with reject (terminal) and refer-back from pending or approved (→ REFERRED_BACK,
 * which is edited and re-submitted like a draft).
 */

// ==================== STATUS ====================

export const PROD_PO_STATUS = {
  DRAFT:             'DRAFT',
  PENDING_APPROVAL:  'PENDING_APPROVAL',
  APPROVED:          'APPROVED',
  REJECTED:          'REJECTED',
  CANCELLED:         'CANCELLED',
  REFERRED_BACK:     'REFERRED_BACK',
};

// A Draft or Referred-back production PO is not printed for a unit or vendor: it is not approved yet. The view
// and the three lists apply the same rule (U149).
export const PRINT_BLOCKED_STATUSES = [PROD_PO_STATUS.DRAFT, PROD_PO_STATUS.REFERRED_BACK];
export const isPrintBlocked = (status) => PRINT_BLOCKED_STATUSES.includes(status);
export const PRINT_BLOCKED_TIP = 'Submit/approve before printing for a unit/vendor';

const STATUS_LABELS = {
  [PROD_PO_STATUS.DRAFT]:            'Draft',
  [PROD_PO_STATUS.PENDING_APPROVAL]: 'Pending Approval',
  [PROD_PO_STATUS.APPROVED]:         'Approved',
  [PROD_PO_STATUS.REJECTED]:         'Rejected',
  [PROD_PO_STATUS.CANCELLED]:        'Cancelled',
  [PROD_PO_STATUS.REFERRED_BACK]:    'Referred Back',
};

export const getStatusLabel = (status) => {
  if (!status) return '';
  return STATUS_LABELS[status] || status.replace(/_/g, ' ');
};

// Status-driven action gating
export const EDITABLE_STATUSES    = [PROD_PO_STATUS.DRAFT, PROD_PO_STATUS.REFERRED_BACK];
export const SUBMITTABLE_STATUSES = [PROD_PO_STATUS.DRAFT, PROD_PO_STATUS.REFERRED_BACK];
export const APPROVABLE_STATUSES  = [PROD_PO_STATUS.PENDING_APPROVAL];
export const CANCELLABLE_STATUSES = [PROD_PO_STATUS.DRAFT, PROD_PO_STATUS.PENDING_APPROVAL, PROD_PO_STATUS.APPROVED, PROD_PO_STATUS.REFERRED_BACK];
export const DELETABLE_STATUSES   = [PROD_PO_STATUS.DRAFT];

// Status-change actions handled by the (mock) server
export const PO_ACTION = {
  SUBMIT:     'SUBMIT',
  APPROVE:    'APPROVE',
  REJECT:     'REJECT',
  REFER_BACK: 'REFER_BACK',
  CANCEL:     'CANCEL',
};

// ==================== PO TYPES ====================

export const PO_TYPE = {
  CUTTING:    'CUTTING',
  WORK_ORDER: 'WORK_ORDER',
  FINISHING:  'FINISHING',
};

// Per-type display + routing metadata (no JSX here — icons live in components).
export const PO_TYPE_META = {
  [PO_TYPE.CUTTING]: {
    key: PO_TYPE.CUTTING,
    label: 'Cutting PO',
    short: 'Cutting',
    stage: 'Cutting',
    prefix: 'CPO',
    noField: 'cuttingPoNo',
    permission: 'cutting-po',
    basePath: '/purchase-orders/cutting-po',
    listPath: '/purchase-orders/cutting-po/list',
    newPath: '/purchase-orders/cutting-po/new',
    accent: '#1677ff',
  },
  [PO_TYPE.WORK_ORDER]: {
    key: PO_TYPE.WORK_ORDER,
    label: 'Work Order',
    short: 'Sewing',
    stage: 'Sewing',
    prefix: 'WO',
    noField: 'workOrderNo',
    permission: 'work-order',
    basePath: '/purchase-orders/work-order',
    listPath: '/purchase-orders/work-order/list',
    newPath: '/purchase-orders/work-order/new',
    accent: '#722ed1',
  },
  [PO_TYPE.FINISHING]: {
    key: PO_TYPE.FINISHING,
    label: 'Finishing PO',
    short: 'Finishing',
    stage: 'Finishing',
    prefix: 'FPO',
    noField: 'finishingPoNo',
    permission: 'finishing-po',
    basePath: '/purchase-orders/finishing-po',
    listPath: '/purchase-orders/finishing-po/list',
    newPath: '/purchase-orders/finishing-po/new',
    accent: '#13c2c2',
  },
};

// ==================== PROCESSING UNIT (Unit / Vendor) ====================

export const PROCESSING_UNIT_TYPE = {
  UNIT:   'UNIT',
  VENDOR: 'VENDOR',
};

export const PROCESSING_UNIT_OPTIONS = [
  { value: PROCESSING_UNIT_TYPE.UNIT,   label: 'In-house Unit' },
  { value: PROCESSING_UNIT_TYPE.VENDOR, label: 'Outsource Vendor' },
];

// ==================== FINISHING PROCESSES ====================

export const FINISHING_PROCESS = {
  TRIMMING: 'TRIMMING',
  CHECKING: 'CHECKING',
  IRONING:  'IRONING',
  PACKING:  'PACKING',
};

// Ordered list (PRD §6.1). Sequence is fixed.
export const FINISHING_PROCESSES = [
  { key: FINISHING_PROCESS.TRIMMING, label: 'Trimming', sequence: 1, description: 'Remove loose threads, stray yarns and excess material.' },
  { key: FINISHING_PROCESS.CHECKING, label: 'Checking', sequence: 2, description: 'Visual + measurement QC of each garment vs. tech pack.' },
  { key: FINISHING_PROCESS.IRONING,  label: 'Ironing',  sequence: 3, description: 'Press / steam to remove wrinkles and achieve finish.' },
  { key: FINISHING_PROCESS.PACKING,  label: 'Packing',  sequence: 4, description: 'Fold, tag, poly-bag and carton packing.' },
];

export const getProcessLabel = (key) =>
  FINISHING_PROCESSES.find((p) => p.key === key)?.label || key;

// ==================== PP SAMPLE GATE ====================

export const PP_SAMPLE_STATUS = {
  COMPLETED: 'COMPLETED',
  PENDING:   'PENDING',
  REVOKED:   'REVOKED', // approved earlier, later revoked → compliance flag (PRD §3.2)
};

export const isPpApproved = (status) => status === PP_SAMPLE_STATUS.COMPLETED;
export const isPpRevoked = (status) => status === PP_SAMPLE_STATUS.REVOKED;

// ==================== CONSUMPTION VARIANCE ====================
// PRD §4.3: Green ≤ ±2%, Yellow 2–5%, Red > 5%.

export const VARIANCE_THRESHOLD = { GREEN: 2, YELLOW: 5 };

export const getVarianceStatus = (variancePercent) => {
  const abs = Math.abs(Number(variancePercent) || 0);
  if (abs <= VARIANCE_THRESHOLD.GREEN) return { level: 'green',  tagColor: 'green',  textColor: '#389e0d', label: 'Within tolerance' };
  if (abs <= VARIANCE_THRESHOLD.YELLOW) return { level: 'yellow', tagColor: 'gold',   textColor: '#d48806', label: 'Review needed' };
  return { level: 'red', tagColor: 'red', textColor: '#cf1322', label: 'Escalation required' };
};

// ==================== CALC HELPERS ====================

// PRD §3.3: Planned Qty = Order Qty + (Order Qty × Allowance %), rounded up — the server's rule
// (ProductionLookupService.plannedQty: allowance ÷ 100 to six places, then the ceiling). Worked in whole
// millionths, so binary floats never add a piece: 100 at 10% is 110, not ceil(110.00000000000001) = 111.
export const computePlannedQty = (orderQty, allowancePercent) => {
  const qty = Math.round(Number(orderQty) || 0);
  const factor = 1000000 + Math.round((Number(allowancePercent) || 0) * 10000);
  return Math.ceil((qty * factor) / 1000000);
};

// What a production PO's planned quantities are measured against for over-authorization: the order's
// quantity planned at the PO's allowance, worked out row by row as the PO's own rows are. A PO's
// quantities include the allowance, so comparing them with the bare order quantity flags every full-order
// PO as over (U146). null when the order's rows are not known.
export const orderPlannedTotal = (items, allowancePercent) => {
  if (!items?.length) return null;
  return items.reduce((t, i) => t + computePlannedQty(i.orderQty, allowancePercent ?? i.allowancePercent), 0);
};

// coverage: { orderQty, authorizedQty } from the server (authorizedQty: the sibling POs' planned quantities)
export const isOverAuthorized = (coverage, thisPoQty, plannedTotal) => {
  if (!coverage) return false;
  const target = plannedTotal ?? (Number(coverage.orderQty) || 0);
  return (Number(coverage.authorizedQty) || 0) + (Number(thisPoQty) || 0) > target;
};

// The note an edited Cutting PO / Work Order shows when its own allowance is not the order's default as it is
// today. The PO does not keep the default it was raised with, so this cannot tell a later change of the
// order's default from an allowance chosen for this PO: it states both, and claims no change (U144).
export const allowanceNote = ({ stored, live } = {}) =>
  `This PO's allowance is ${stored}%; the order's default is now ${live ?? 0}%. If the order's default changed since this PO was raised, review the planned quantities.`;

// PRD §4.1: variance % = ((CAD − BOM) / BOM) × 100.
export const computeVariancePercent = (cadPerPc, bomPerPc) => {
  const bom = Number(bomPerPc) || 0;
  if (!bom) return 0;
  return (((Number(cadPerPc) || 0) - bom) / bom) * 100;
};
