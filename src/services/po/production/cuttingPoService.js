/** Cutting PO API (erp-purchase). */
import axiosInstance from '../../core/axiosInstance';
import { sendProductionPoCommand } from './productionPoCommand';

const BASE = '/cutting-po';

export const listCuttingPos = async (params = {}) => {
  const { data } = await axiosInstance.get(BASE, { params });
  return data;
};

export const getCuttingPo = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/${id}`);
  return data;
};

export const createCuttingPo = async (payload) => {
  const { data } = await axiosInstance.post(BASE, payload);
  return data;
};

export const updateCuttingPo = async (id, payload) => {
  const { data } = await axiosInstance.put(`${BASE}/${id}`, payload);
  return data;
};

/** Submit, refer back or cancel: `payload` carries the PO's current `version` and the `reason`. */
export const changeCuttingPoStatus = async (id, action, payload = {}) => {
  return sendProductionPoCommand(BASE, id, action, payload);
};

export const getApprovedCuttingPos = async (orderId) => {
  const { data } = await axiosInstance.get(`${BASE}/approved`, { params: { orderId } });
  return data || [];
};

export const getCuttingPoCoverage = async (orderId, excludeId) => {
  const { data } = await axiosInstance.get(`${BASE}/coverage`, { params: { orderId, excludeId } });
  return data;
};
