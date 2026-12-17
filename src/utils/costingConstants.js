/**
 * Costing Module Constants
 * Status configuration, dropdown data, and formula helpers for the Costing Module.
 *
 * Status Flow:
 *  (New) → Draft (Save as Draft)
 *  Draft → Final (Submit)
 *  Final → Approved (Approve button — Manager/Admin only)
 *  Final → Draft (Revise — Manager/Admin only)
 */

import { getCurrencySymbol } from './orderConstants';
import { convertToPrimary } from './uomConversions';

// ==================== COSTING STATUS ====================

export const COSTING_STATUS = {
  DRAFT: 'Draft',
  FINAL: 'Final',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export const STATUS_LABELS = {
  [COSTING_STATUS.DRAFT]: 'Draft',
  [COSTING_STATUS.FINAL]: 'Final',
  [COSTING_STATUS.APPROVED]: 'Approved',
  [COSTING_STATUS.REJECTED]: 'Rejected',
};

export const getStatusLabel = (status) => {
  if (!status) return '';
  return STATUS_LABELS[status] || status;
};

export const EDITABLE_STATUSES = [COSTING_STATUS.DRAFT, COSTING_STATUS.REJECTED];
export const DELETABLE_STATUSES = [COSTING_STATUS.DRAFT, COSTING_STATUS.REJECTED];

// ==================== COSTING TYPES ====================

export const COSTING_TYPES = [
  { value: 'FOB', label: 'FOB (Free On Board)' },
  { value: 'CMT', label: 'CMT (Cut-Make-Trim)' },
  { value: 'CIF', label: 'CIF (Cost Insurance Freight)' },
];

// ==================== PRICING UNITS ====================

export const PRICING_UNITS = [
  { value: 'PIECE', label: 'Per Piece' },
  { value: 'DOZEN', label: 'Per Dozen' },
];

// ==================== SEASONS ====================

export const SEASON_CODES = [
  { value: 'SS', label: 'Spring/Summer' },
  { value: 'AW', label: 'Autumn/Winter' },
  { value: 'RS', label: 'Resort' },
  { value: 'PF', label: 'Pre-Fall' },
  { value: 'HO', label: 'Holiday' },
  { value: 'CR', label: 'Cruise' },
  { value: 'CA', label: 'Capsule' },
];

export const SEASON_YEARS = Array.from({ length: 7 }, (_, i) => {
  const yr = new Date().getFullYear() - 1 + i;
  return { value: String(yr), label: String(yr) };
});

// Combined seasons list (used by CostingList filter on CostSheet's combined season field)
export const SEASONS = SEASON_CODES.flatMap((code) =>
  SEASON_YEARS.map((year) => ({
    value: code.value + year.value.slice(-2),
    label: `${code.label} ${year.label}`,
  })),
);

// ==================== FABRIC ====================

export const FABRIC_CLASSIFICATIONS = [
  { value: 'Woven', label: 'Woven' },
  { value: 'Knits', label: 'Knits' },
];

// ==================== CURRENCIES ====================

export const CURRENCIES = [
  { value: 'INR', label: 'INR - Indian Rupee' },
  { value: 'USD', label: 'USD - US Dollar' },
  { value: 'EUR', label: 'EUR - Euro' },
  { value: 'GBP', label: 'GBP - British Pound' },
];

// ==================== DEFAULT KNITS PARTS ====================

export const DEFAULT_KNITS_PARTS = [
  { partName: 'Top / Body', length: '', width: '', nop: 2, gsm: '', gramsPerPart: '' },
  { partName: 'Sleeve Short', length: '', width: '', nop: 2, gsm: '', gramsPerPart: '' },
  { partName: 'Neck Binding', length: '', width: '', nop: 1, gsm: '', gramsPerPart: '' },
  { partName: 'Collar', length: '', width: '', nop: 1, gsm: '', gramsPerPart: '' },
  { partName: 'Cuff', length: '', width: '', nop: 2, gsm: '', gramsPerPart: '' },
];

// ==================== ALLOWED FILE TYPES ====================

export const ALLOWED_FILE_TYPES = [
  'image/jpeg', 'image/png', 'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

export const MAX_FILE_SIZE_MB = 5;

// ==================== ATTACHMENT CATEGORIES ====================

export const ATTACHMENT_CATEGORIES = [
  { value: 'TECHPACK', label: 'Techpack', accept: '.pdf,.doc,.docx,.jpg,.jpeg,.png', icon: 'file-text' },
  { value: 'MEASUREMENT_CHART', label: 'Measurement Chart', accept: '.pdf,.jpg,.jpeg,.png,.xls,.xlsx', icon: 'file-search' },
  { value: 'OTHER', label: 'Other Uploads', accept: '.pdf,.doc,.docx,.jpg,.jpeg,.png,.xls,.xlsx', icon: 'folder-open' },
];

// ==================== FORMULA HELPERS ====================

/**
 * Calculate fabric net cost per row.
 *
 * Consumption is held in the item's SECONDARY UOM (59.33 GMS) while the price is the
 * purchase rate per PRIMARY UOM (₹600/kg), so the quantity is restated in the primary
 * UOM first. `uomConversionFactor` is null whenever no conversion applies, in which case
 * `convertToPrimary` passes the quantity straight through.
 *
 * Net Cost = (Consumption ÷ Factor) × Fabric Price × (1 + Allowance%) × (1 + Wastage%)
 */
export const calcFabricNetCost = (consumption, fabricPrice, allowancePct = 0, wastagePct = 0, uomConversionFactor = null) => {
  const qty = convertToPrimary(Number(consumption) || 0, uomConversionFactor) || 0;
  const p = Number(fabricPrice) || 0;
  const a = Number(allowancePct) || 0;
  const w = Number(wastagePct) || 0;
  return qty * p * (1 + a / 100) * (1 + w / 100);
};

/**
 * Calculate trim price per row.
 * Same secondary-to-primary restatement as fabric — thread is consumed in MTR but
 * bought by the cone.
 *
 * Price = (Consumption ÷ Factor) × Cost
 */
export const calcTrimPrice = (consumption, cost, uomConversionFactor = null) => {
  const qty = convertToPrimary(Number(consumption) || 0, uomConversionFactor) || 0;
  return qty * (Number(cost) || 0);
};

/**
 * Calculate knits grams per part
 * Grams = L × W × NOP × GSM / 10000
 */
export const calcKnitsGramsPerPart = (length, width, nop, gsm) => {
  const l = Number(length) || 0;
  const w = Number(width) || 0;
  const n = Number(nop) || 0;
  const g = Number(gsm) || 0;
  if (l === 0 || w === 0 || n === 0 || g === 0) return 0;
  return (l * w * n * g) / 10000;
};

/**
 * Calculate total knits consumption in GRAMS — the unit the per-part formula above
 * actually produces.
 *
 * Deliberately NOT converted to kg here: the caller restates it in whichever UOM the
 * target fabric row is consumed in (see `convertGramsTo`). Converting to kg
 * unconditionally is what put a 0.059 kg figure into a field labelled GMS.
 *
 * Total = Sum of Grams per Part
 */
export const calcKnitsTotalGrams = (parts) =>
  parts.reduce((sum, p) => sum + (Number(p.gramsPerPart) || 0), 0);

/**
 * Calculate total making price
 * = Fabric + Trims + Manufacturing + Markup
 */
export const calcTotalMakingPrice = (fabricTotal, trimsTotal, mfgTotal, markupTotal) => {
  return (Number(fabricTotal) || 0) +
    (Number(trimsTotal) || 0) +
    (Number(mfgTotal) || 0) +
    (Number(markupTotal) || 0);
};

/**
 * Calculate total overhead charges
 * = (Agent Commission % + Profit %) × Total Making Price / 100
 */
export const calcTotalOverheadCharges = (agentPct, profitPct, totalMakingPrice) => {
  const a = Number(agentPct) || 0;
  const p = Number(profitPct) || 0;
  const tmp = Number(totalMakingPrice) || 0;
  return ((a + p) / 100) * tmp;
};

/**
 * Calculate final price in quote currency
 * = Total Price / Actual Rate
 */
export const calcFinalPrice = (totalPrice, actualRate) => {
  const tp = Number(totalPrice) || 0;
  const rate = Number(actualRate) || 1;
  if (rate === 0) return 0;
  return tp / rate;
};

/**
 * Auto-calculate profit % from target price
 * Profit % = ((Target Price − Total Making Price − Commission) / Total Making Price) × 100
 */
export const calcAutoProfit = (targetPrice, totalMakingPrice, agentCommissionPct) => {
  const tp = Number(targetPrice) || 0;
  const tmp = Number(totalMakingPrice) || 0;
  const commPct = Number(agentCommissionPct) || 0;
  if (tmp === 0) return 0;
  const commAmount = (commPct / 100) * tmp;
  return ((tp - tmp - commAmount) / tmp) * 100;
};

/**
 * Format currency value with symbol
 */
export const formatCurrency = (amount, currency = 'INR') => {
  if (amount === null || amount === undefined || isNaN(amount)) return `${getCurrencySymbol(currency)} 0.00`;
  return `${getCurrencySymbol(currency)} ${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Convert final price to USD equivalent
 * Uses INR as the cross-currency bridge:
 *   totalPrice (INR) = finalPrice × actualRate
 *   finalPriceUsd = totalPrice / usdToInrRate
 */
export const calcFinalPriceUsd = (finalPrice, quoteCurrency, actualRate, usdToInrRate = 83.80) => {
  if (quoteCurrency === 'USD') return Number(finalPrice) || 0;
  const fp = Number(finalPrice) || 0;
  const ar = Number(actualRate) || 1;
  const usdRate = Number(usdToInrRate) || 1;
  if (usdRate === 0) return 0;
  return (fp * ar) / usdRate;
};
