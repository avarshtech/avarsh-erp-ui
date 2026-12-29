/**
 * Shared lookups for the Production PO screens — eligible orders, stock by BOM,
 * vendors, units, PP-sample gate.
 */
import axiosInstance from '../../core/axiosInstance';

// Confirmed orders enriched with BOM, PP status, allowance, garment processes and matrix rows.
export const getConfirmedOrders = async () => {
  const { data } = await axiosInstance.get('/production/eligible-orders');
  return data || [];
};

export const getOrderForPo = async (orderId) => {
  const { data } = await axiosInstance.get(`/production/eligible-orders/${orderId}`);
  return data;
};

export const getPpApprovalStatus = async (orderId) => {
  const { data } = await axiosInstance.get(`/production/pp-status/${orderId}`);
  return data?.status;
};

// Mark the PP sample approved/pending for an order (drives the PO submit gate).
export const setPpApprovalStatus = async (orderId, status = 'COMPLETED') => {
  const { data } = await axiosInstance.patch(`/production/pp-status/${orderId}`, { status });
  return data?.status;
};

/**
 * Stock availability for the order's BOM items.
 * order: { id, bomId, orderNo } (the eligible-order / PO record in state).
 * opts.rows: the PO's size-colour rows ({ color, size, plannedQty }). Given, each colour's fabric line is figured on
 * the PO's pieces of that colour, not its total (B3): the rows go in the body of a POST, which the API reads as a
 * view, as it does the GET. Each row then carries the pieces it covers as plannedQty.
 * opts.fabricCads: with rows, each fabric line's own CAD figure ([{ bomLineId, cadPerPc }]), so a line with one is
 * required at it before the PO is saved (U127); a line without one takes cadPerPc (the main fabric's) or its BOM's.
 */
export const getStockByBom = async (order, kind = 'fabric', opts = {}) => {
  const bomId = order?.bomId;
  if (!bomId) return [];
  const query = {
    kind,
    plannedQty: opts.plannedQty,
    cadPerPc: opts.cadPerPc,
    orderNo: order?.orderNo,
    excludeType: opts.excludeType,
    excludePoId: opts.excludePoId,
    // stock at the branch the PO is made at; absent = the working branch, else everywhere
    branchId: opts.branchId || undefined,
  };
  if (Array.isArray(opts.rows)) {
    const rows = opts.rows.map((r) => ({ color: r.color, size: r.size, plannedQty: r.plannedQty }));
    const fabricCads = Array.isArray(opts.fabricCads)
      ? { fabricCads: opts.fabricCads.map((c) => ({ bomLineId: c.bomLineId, cadPerPc: c.cadPerPc })) }
      : undefined;
    const { data } = await axiosInstance.post(`/production/stock-by-bom/${bomId}`, { ...query, rows, ...fabricCads });
    return data || [];
  }
  const { data } = await axiosInstance.get(`/production/stock-by-bom/${bomId}`, { params: query });
  return data || [];
};

// Consumption comparison rows are the fabric stock rows — no separate endpoint needed.
// Per-piece figures are in perPcUom (Gms); totals divide by uomDivisor into reqUom (Kg). Each row's plannedQty is
// the server's: the pieces of its colour on a colour's fabric line, else the PO's total (B3). fabricCads: the PO's own
// figure per fabric line, as stored (U127); each row keeps its BOM line, which those figures are saved by.
export const getConsumptionComparison = async (order, cadPerPc, plannedQty, rows, fabricCads) => {
  const stockRows = await getStockByBom(order, 'fabric', { cadPerPc, plannedQty, rows, fabricCads });
  return stockRows.map((r) => ({
    key: r.key, bomLineId: r.bomLineId, itemId: r.itemId, itemCode: r.itemCode, itemName: r.itemName, uom: r.uom,
    variantCode: r.variantCode, variantName: r.variantName,
    perPcUom: r.perPcUom || r.uom, reqUom: r.reqUom || r.stockUom || r.uom, uomDivisor: r.uomDivisor || 1,
    bomPerPc: r.bomPerPc, cadPerPc: r.cadPerPc, plannedQty: r.plannedQty ?? plannedQty,
  }));
};

/** In-house units; narrowed to one branch when the PO already knows where it is made. */
export const getProcessingUnits = async (type, branchId) => {
  const { data } = await axiosInstance.get('/units/active', { params: branchId ? { branchId } : undefined });
  return (data || []).map((f) => ({ id: f.id, name: f.unitName || f.name, branchId: f.branchId }));
};

// Every production vendor: the API has no filter by service, so a caller's service name is not sent.
export const getVendors = async () => {
  const { data } = await axiosInstance.get('/production/vendors');
  return data || [];
};

// The sewing lines of an in-house unit, from the production-line master, as select options (the Work Order stores
// the line's id). Silent: a Work Order user may not be allowed to read the master; the select is then empty and
// the field stays optional (U151).
export const getSewingLines = async (unitId) => {
  if (!unitId) return [];
  const { data } = await axiosInstance.get('/production-lines', { params: { unitId }, silent: true });
  return (data || [])
    .filter((l) => !l.lineType || l.lineType === 'SEWING')
    .map((l) => ({ value: String(l.id), label: l.name }));
};
