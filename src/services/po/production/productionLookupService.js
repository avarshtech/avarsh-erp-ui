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
 */
export const getStockByBom = async (order, kind = 'fabric', opts = {}) => {
  const bomId = order?.bomId;
  if (!bomId) return [];
  const { data } = await axiosInstance.get(`/production/stock-by-bom/${bomId}`, {
    params: {
      kind,
      plannedQty: opts.plannedQty,
      cadPerPc: opts.cadPerPc,
      orderNo: order?.orderNo,
      excludeType: opts.excludeType,
      excludePoId: opts.excludePoId,
      // stock at the branch the PO is made at; absent = the working branch, else everywhere
      branchId: opts.branchId || undefined,
    },
  });
  return data || [];
};

// Consumption comparison rows are the fabric stock rows — no separate endpoint needed.
// Per-piece figures are in perPcUom (Gms); totals divide by uomDivisor into reqUom (Kg).
export const getConsumptionComparison = async (order, cadPerPc, plannedQty) => {
  const rows = await getStockByBom(order, 'fabric', { cadPerPc, plannedQty });
  return rows.map((r) => ({
    key: r.key, itemCode: r.itemCode, itemName: r.itemName, uom: r.uom,
    perPcUom: r.perPcUom || r.uom, reqUom: r.reqUom || r.stockUom || r.uom, uomDivisor: r.uomDivisor || 1,
    bomPerPc: r.bomPerPc, cadPerPc: r.cadPerPc, plannedQty: plannedQty ?? r.plannedQty,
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
