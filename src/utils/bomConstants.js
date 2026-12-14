/**
 * BOM Module Constants
 */

import { convertQuantity, sameUom } from './uomConversions';
import { formatAmount } from './formatters';

// ==================== BOM STATUS ====================

export const BOM_STATUS = {
  DRAFT: 'DRAFT',
  CREATED: 'CREATED',
};

const STATUS_LABELS = {
  [BOM_STATUS.DRAFT]: 'Draft',
  [BOM_STATUS.CREATED]: 'Created',
};

export const getStatusLabel = (status) => {
  if (!status) return '';
  return STATUS_LABELS[status] || status.replace(/_/g, ' ');
};

export const EDITABLE_STATUSES = [BOM_STATUS.DRAFT, BOM_STATUS.CREATED];

// ==================== PROCESS TYPES ====================

export const PROCESS_TYPES = {
  MATERIAL_PURCHASE: 'MATERIAL_PURCHASE',
  FABRIC_DYEING: 'FABRIC_DYEING',
  FABRIC_PRINTING: 'FABRIC_PRINTING',
};

// Process types that trigger the allowance popup
export const ALLOWANCE_POPUP_PROCESS_TYPES = [
  PROCESS_TYPES.FABRIC_DYEING,
  PROCESS_TYPES.FABRIC_PRINTING,
];

// ==================== QTY CALCULATION BASIS ====================

export const QTY_CALC_BASIS = {
  TOTAL: 'TOTAL',
  BUYER_PO: 'BUYER_PO',
};

export const QTY_CALC_BASIS_OPTIONS = [
  { value: QTY_CALC_BASIS.TOTAL, label: 'Total Qty' },
  { value: QTY_CALC_BASIS.BUYER_PO, label: 'Buyer PO' },
];

// ==================== CONSUMPTION MODE ====================

export const CONSUMPTION_MODE = {
  SIMPLE: 'SIMPLE',
  SIZE_WISE: 'SIZE_WISE',
  VARIANT_PER_SIZE: 'VARIANT_PER_SIZE',
};

export const CONSUMPTION_MODE_OPTIONS = [
  { value: CONSUMPTION_MODE.SIMPLE, label: 'Simple' },
  { value: CONSUMPTION_MODE.SIZE_WISE, label: 'Size-wise' },
  { value: CONSUMPTION_MODE.VARIANT_PER_SIZE, label: 'Variant/size' },
];

// ==================== CALCULATION HELPERS ====================

/**
 * Calculate purchase quantity with additive allowances (BR-07).
 * Purchase Qty = Base Qty + (Base Qty × Process Loss%) + (Base Qty × Rejection%)
 */
export const calcPurchaseQty = (baseQty, processLossPercent = 0, rejectionPercent = 0) => {
  const base = Number(baseQty) || 0;
  const loss = base * (Number(processLossPercent) / 100);
  const rejection = base * (Number(rejectionPercent) / 100);
  return base + loss + rejection;
};

/**
 * Purchase quantity for a single BOM line, in the line's CONSUMPTION (secondary) UOM.
 *
 * Matrix modes apply rejection and shipment per size, since those can differ by size; simple
 * mode applies them flat. Process loss belongs to the process, not the size, so every mode adds
 * each process's loss % to every size alike. Returns null when the line has no quantity yet,
 * and the bare total when no allowances are configured.
 *
 * Convert the result with convertToPrimary() to get the quantity the PO is raised in.
 *
 * @param line          BOM line
 * @param totalQty      pre-computed total qty for the line (consumption UOM)
 * @param orderQtyGrid  { [color]: { [size]: qty } } — required for matrix modes
 * @param allSizes      sizes to walk in matrix modes
 */
export const calcLinePurchaseQty = (line, totalQty, orderQtyGrid = {}, allSizes = []) => {
  if (!totalQty) return null;
  const allowances = line?.processAllowances || [];
  if (!allowances.length) return totalQty;

  const mode = line?.consumptionMode || CONSUMPTION_MODE.SIMPLE;
  const isMatrixMode =
    mode === CONSUMPTION_MODE.SIZE_WISE || mode === CONSUMPTION_MODE.VARIANT_PER_SIZE;

  const loss = allowances.reduce((s, a) => s + (Number(a.processLossPercent) || 0), 0);

  if (isMatrixMode && line?.consumptionMatrix) {
    let total = 0;
    allSizes.forEach((size) => {
      let sizeReq = 0;
      Object.entries(line.consumptionMatrix).forEach(([color, szMap]) => {
        sizeReq += (Number(szMap?.[size]) || 0) * (orderQtyGrid[color]?.[size] || 0);
      });
      let rejTotal = 0;
      let shipTotal = 0;
      allowances.forEach((a) => {
        const sa = a.sizeAllowances?.[size];
        rejTotal += Number(sa?.rejectionPercent ?? a.rejectionPercent) || 0;
        shipTotal += Number(sa?.shipmentAllowancePercent ?? a.shipmentAllowancePercent) || 0;
      });
      total += sizeReq + sizeReq * ((loss + rejTotal + shipTotal) / 100);
    });
    return total;
  }

  const rej = allowances.reduce((s, a) => s + (Number(a.rejectionPercent) || 0), 0);
  const ship = allowances.reduce((s, a) => s + (Number(a.shipmentAllowancePercent) || 0), 0);
  return calcPurchaseQty(totalQty, loss, rej + ship);
};

/**
 * The allowances a line keeps once its processes change: a removed process's loss, rejection and
 * shipment percentages must not stay in the purchase quantity.
 */
export const pruneProcessAllowances = (allowances, processIds = []) =>
  (allowances || []).filter((a) => processIds.includes(a.processId));

/**
 * Rows for the process-allowance dialog: each selected process with the values already saved on
 * the line (per-size values included), or the process master's defaults for a process that has
 * none yet. Adding a process must not reset the allowances the user already edited.
 *
 * @param processes  the selected process masters, in order
 * @param saved      the line's processAllowances
 */
export const allowanceDialogRows = (processes, saved = []) => {
  const byProcess = {};
  (saved || []).forEach((a) => { byProcess[a.processId] = a; });
  return (processes || []).map((p) => {
    const s = byProcess[p.id];
    return {
      id: p.id,
      processName: p.processName,
      defaultShrinkageInches: s?.shrinkageInches ?? p.defaultShrinkageInches ?? 0,
      defaultProcessLossPercent: s?.processLossPercent ?? p.defaultProcessLossPercent ?? 0,
      defaultRejectionPercent: s?.rejectionPercent ?? p.defaultRejectionPercent ?? 0,
      defaultShipmentAllowancePercent: s?.shipmentAllowancePercent ?? p.defaultShipmentAllowancePercent ?? 0,
      sizeAllowances: s?.sizeAllowances || {},
    };
  });
};

/**
 * The process names a saved BOM line carries, by process id: from its stored processes
 * ({ id, processName }) and, for an entry saved without a name, from its allowances. Kept on
 * the line so a process that has since been retired keeps its name on screen and on save.
 */
export const savedProcessNames = (processes, allowances) => {
  const names = {};
  (allowances || []).forEach((a) => {
    if (a?.processId != null && a.processName) names[a.processId] = a.processName;
  });
  (Array.isArray(processes) ? processes : []).forEach((p) => {
    if (p && typeof p === 'object' && p.id != null && p.processName) names[p.id] = p.processName;
  });
  return names;
};

/**
 * The line's selected processes as masters, in order: the active master when the process is
 * still in the list, otherwise { id, processName } from the names the line was loaded with
 * (no defaults, so the dialog keeps the line's saved allowance for it).
 *
 * @param ids          the line's process ids
 * @param activeList   the active process masters
 * @param knownNames   { [id]: name } from savedProcessNames
 */
export const resolveLineProcesses = (ids, activeList = [], knownNames = {}) =>
  (ids || []).map((id) => (activeList || []).find((p) => p.id === id)
    || { id, processName: knownNames?.[id] || String(id) });

/**
 * A consumption figure given in another unit (the AI calculator answers in kg or m) restated in
 * the BOM line's consumption unit, rounded to 4 decimals. Masses convert through grams and
 * lengths through metres; for units that cannot be converted the value comes back as-is with
 * `converted: false`, so the caller can warn.
 */
export const toLineConsumptionUnit = (value, fromUom, lineUom) => {
  if (value == null || !fromUom || !lineUom || sameUom(fromUom, lineUom)) return { value, converted: true };
  const v = convertQuantity(value, fromUom, lineUom);
  if (v == null) return { value, converted: false };
  return { value: Math.round(v * 10000) / 10000, converted: true };
};

/**
 * Purchase quantities summed per unit, so a total never adds metres to pieces. Entries without a
 * quantity are skipped; units are matched with sameUom and labelled upper-case, in the order they
 * first appear.
 *
 * @param entries  [{ qty, uom }]
 * @returns        [{ uom, qty }]
 */
export const purchaseTotalsByUom = (entries) => {
  const totals = [];
  (entries || []).forEach((e) => {
    const qty = Number(e?.qty);
    if (!Number.isFinite(qty) || qty === 0) return;
    const uom = String(e.uom || '').trim();
    const group = totals.find((t) => (uom === '' ? t.uom === '' : sameUom(t.uom, uom)));
    if (group) group.qty += qty;
    else totals.push({ uom: uom.toUpperCase(), qty });
  });
  return totals;
};

/** "1,250 M · 6,180 PCS": each unit's total in en-IN with up to 2 decimals; '' when there is none. */
export const formatPurchaseTotals = (totals) => (totals || [])
  .map((t) => `${formatAmount(t.qty, { maxDecimals: 2 })}${t.uom ? ` ${t.uom}` : ''}`)
  .join(' · ');

/**
 * A saved BOM line's purchase quantity in the unit the PO is raised in: purchaseQtyPrimary in
 * purchaseUom, or, on a line saved before conversions, purchaseQty in its consumption unit.
 */
export const savedLinePurchase = (line) => (line?.purchaseQtyPrimary != null
  ? { qty: line.purchaseQtyPrimary, uom: line.purchaseUom || line.uom }
  : { qty: line?.purchaseQty, uom: line?.uom });

/**
 * Partial color match: variant color "18-1655 TCX / Mars Red" should match
 * order color "18-1655", "Mars Red", "Red", etc.
 * Splits both on "/" and checks if any token from the order color appears in
 * the variant color or vice-versa.
 */
export const colorMatchesPartial = (variantColor, orderColor) => {
  if (!variantColor || !orderColor) return false;
  const vc = variantColor.trim().toLowerCase();
  const oc = orderColor.trim().toLowerCase();
  // Exact match
  if (vc === oc) return true;
  // Direct substring containment
  if (vc.includes(oc) || oc.includes(vc)) return true;
  // Token-based: split on "/" separators → check each token
  const variantTokens = vc.split(/\s*[/]\s*/).map((t) => t.trim()).filter(Boolean);
  const orderTokens = oc.split(/\s*[/]\s*/).map((t) => t.trim()).filter(Boolean);
  return variantTokens.some((vt) =>
    orderTokens.some((ot) => vt.includes(ot) || ot.includes(vt)),
  );
};

/**
 * The order colour a fabric variant's colour stands for, among one order line's colours.
 * An exact match (trimmed, case-insensitive) wins; a partial match counts only when it is the
 * only one, so "White" is never sized on "Off White", nor "Grey" on "Grey Melange".
 * Returns null when there is no match or the partial match is ambiguous.
 */
export const pickOrderColor = (colors, variantColor) => {
  if (!variantColor) return null;
  const want = String(variantColor).trim().toLowerCase();
  const named = (colors || []).filter((c) => c?.name);
  const exact = named.find((c) => c.name.trim().toLowerCase() === want);
  if (exact) return exact;
  const partial = named.filter((c) => colorMatchesPartial(variantColor, c.name));
  return partial.length === 1 ? partial[0] : null;
};

/**
 * Calculate purchase width with shrinkage (BR-08).
 * Purchase Width = Finished Width + Shrinkage (inches)
 */
export const calcPurchaseWidth = (finishedWidth, shrinkageInches = 0) => {
  return (Number(finishedWidth) || 0) + (Number(shrinkageInches) || 0);
};

/**
 * A fabric variant's finished width in inches, read from its W / Width attribute in any case
 * ("72 inch", '58"', 60). Null when the variant has no width.
 */
export const variantWidthInches = (attributes) => {
  if (!attributes) return null;
  const key = Object.keys(attributes).find((k) => ['w', 'width'].includes(k.toLowerCase()) && attributes[k] != null && attributes[k] !== '');
  if (!key) return null;
  const width = Number(String(attributes[key]).replace(/[^0-9.]/g, ''));
  return Number.isFinite(width) && width > 0 ? width : null;
};

/**
 * Purchase width per variant for a Variant-per-size fabric line, where each size is mapped to
 * its own variant and so its own finished width. One entry per variant, in size order, with the
 * sizes it covers; width and purchaseWidth are null for a variant with no width attribute.
 *
 * @param sizes             sizes in display order
 * @param variantMapping    { [size]: variantId }
 * @param variants          the item's variants ({ id, attributes })
 * @param shrinkageInches   total shrinkage of the line's processes
 */
export const variantPurchaseWidths = (sizes, variantMapping, variants, shrinkageInches = 0) => {
  const groups = new Map();
  (sizes || []).forEach((size) => {
    const variantId = variantMapping?.[size];
    if (variantId == null) return;
    if (!groups.has(variantId)) {
      const variant = (variants || []).find((v) => v.id === variantId);
      const width = variantWidthInches(variant?.attributes);
      groups.set(variantId, {
        variantId,
        sizes: [],
        width,
        purchaseWidth: width == null ? null : calcPurchaseWidth(width, shrinkageInches),
      });
    }
    groups.get(variantId).sizes.push(size);
  });
  return [...groups.values()];
};

/**
 * Calculate total qty for trims.
 * Total Qty = Consumption per Garment × Order Qty
 */
export const calcTrimsTotal = (consumptionPerGarment, orderQty) => {
  return (Number(consumptionPerGarment) || 0) * (Number(orderQty) || 0);
};

// ==================== MATRIX CALCULATION HELPERS ====================

/**
 * Build an order quantity grid { color: { size: qty } } from orderLineSummary.
 * Sums across all POs (or filters by a specific PO).
 */
export const buildOrderQtyGrid = (orderLineSummary, buyerPoNo = null) => {
  const grid = {};
  const lines = buyerPoNo
    ? orderLineSummary.filter((ol) => ol.buyerPoNo === buyerPoNo)
    : orderLineSummary;
  lines.forEach((ol) => {
    (ol.colors || []).forEach((cr) => {
      const color = cr.name;
      if (!grid[color]) grid[color] = {};
      Object.entries(cr.quantities || {}).forEach(([size, qty]) => {
        grid[color][size] = (grid[color][size] || 0) + (Number(qty) || 0);
      });
    });
  });
  return grid;
};

/**
 * Calculate total requirement from a consumption matrix and order qty grid.
 * For each cell: consumption[color][size] × orderQty[color][size], then sum all.
 */
export const calcMatrixTotal = (consumptionMatrix, orderQtyGrid) => {
  if (!consumptionMatrix || !orderQtyGrid) return 0;
  let total = 0;
  Object.entries(consumptionMatrix).forEach(([color, sizes]) => {
    Object.entries(sizes || {}).forEach(([size, consumption]) => {
      const orderQty = orderQtyGrid[color]?.[size] || 0;
      total += (Number(consumption) || 0) * orderQty;
    });
  });
  return total;
};

/**
 * Calculate per-variant purchase qty breakdown for VARIANT_PER_SIZE mode.
 * Groups requirement by variant (via variantMapping) and applies per-size allowances.
 * Returns: [{ variantId, size, totalReq, allowancePercent, purchaseQty }]
 */
export const calcVariantBreakdown = (consumptionMatrix, orderQtyGrid, variantMapping, processAllowances) => {
  if (!consumptionMatrix || !orderQtyGrid || !variantMapping) return [];
  const sizeReqs = {};

  // Sum requirement per size across all colors
  Object.entries(consumptionMatrix).forEach(([color, sizes]) => {
    Object.entries(sizes || {}).forEach(([size, consumption]) => {
      const orderQty = orderQtyGrid[color]?.[size] || 0;
      const req = (Number(consumption) || 0) * orderQty;
      sizeReqs[size] = (sizeReqs[size] || 0) + req;
    });
  });

  // Build per-size aggregate allowance from all processes
  const sizeAllowanceMap = {};
  (processAllowances || []).forEach((pa) => {
    const sa = pa.sizeAllowances || {};
    Object.entries(sa).forEach(([size, allowance]) => {
      if (!sizeAllowanceMap[size]) sizeAllowanceMap[size] = { rejection: 0, shipment: 0 };
      sizeAllowanceMap[size].rejection += Number(allowance.rejectionPercent) || 0;
      sizeAllowanceMap[size].shipment += Number(allowance.shipmentAllowancePercent) || 0;
    });
    // For sizes without sizeAllowances, use flat defaults
    Object.keys(sizeReqs).forEach((size) => {
      if (!sa[size] && !sizeAllowanceMap[size]) {
        if (!sizeAllowanceMap[size]) sizeAllowanceMap[size] = { rejection: 0, shipment: 0 };
        sizeAllowanceMap[size].rejection += Number(pa.rejectionPercent) || 0;
        sizeAllowanceMap[size].shipment += Number(pa.shipmentAllowancePercent) || 0;
      }
    });
  });

  return Object.entries(variantMapping).map(([size, variantId]) => {
    const totalReq = sizeReqs[size] || 0;
    const allow = sizeAllowanceMap[size] || { rejection: 0, shipment: 0 };
    const allowancePercent = allow.rejection + allow.shipment;
    const purchaseQty = totalReq + totalReq * (allowancePercent / 100);
    return { variantId, size, totalReq, allowancePercent, purchaseQty };
  });
};

// ==================== DEFAULT PARTS NAME OPTIONS ====================

export const PARTS_NAME_OPTIONS = [
  'Body',
  'Front Panel',
  'Back Panel',
  'Sleeves',
  'Collar',
  'Cuff',
  'Placket',
  'Pocket',
  'Lining',
  'Interlining',
  'Waistband',
  'Yoke',
  'Hood',
  'Placket & Cuff',
];
