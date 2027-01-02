/** Work Order (Sewing PO) API (erp-purchase). */
import axiosInstance from '../../core/axiosInstance';
import { sendProductionPoCommand } from './productionPoCommand';

const BASE = '/work-order';

export const listWorkOrders = async (params = {}) => {
  const { data } = await axiosInstance.get(BASE, { params });
  return data;
};

export const getWorkOrder = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/${id}`);
  return data;
};

export const createWorkOrder = async (payload) => {
  const { data } = await axiosInstance.post(BASE, payload);
  return data;
};

export const updateWorkOrder = async (id, payload) => {
  const { data } = await axiosInstance.put(`${BASE}/${id}`, payload);
  return data;
};

/** Submit, refer back or cancel: `payload` carries the Work Order's current `version` and the `reason`. */
export const changeWorkOrderStatus = async (id, action, payload = {}) => {
  return sendProductionPoCommand(BASE, id, action, payload);
};

/** Everything the Work Order print sheet shows — order details, fabrics, size grid, accessories. */
export const getWorkOrderPrint = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/${id}/print`);
  return data;
};

export const getApprovedWorkOrders = async (orderId) => {
  const { data } = await axiosInstance.get(`${BASE}/approved`, { params: { orderId } });
  return data || [];
};

/** The order's Cut Panel / Garment processes with no job-work PO raised yet; a Work Order waits for them. */
export const getWorkOrderJobWorkGaps = async (orderId) => {
  const { data } = await axiosInstance.get(`${BASE}/job-work-gaps`, { params: { orderId } });
  return data || [];
};

/** Whether the CAD marker's consumption includes wastage: { cadWastageBasis: INCLUDED|EXCLUDED, cadWastagePct }. */
export const setWorkOrderCadWastage = async (id, payload) => {
  const { data } = await axiosInstance.patch(`${BASE}/${id}/cad-wastage`, payload);
  return data;
};

export const getWorkOrderCoverage = async (orderId, excludeId) => {
  const { data } = await axiosInstance.get(`${BASE}/coverage`, { params: { orderId, excludeId } });
  return data;
};
