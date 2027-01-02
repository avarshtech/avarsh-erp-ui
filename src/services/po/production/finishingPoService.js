/** Finishing PO API (erp-purchase). */
import axiosInstance from '../../core/axiosInstance';
import { sendProductionPoCommand } from './productionPoCommand';

const BASE = '/finishing-po';

export const listFinishingPos = async (params = {}) => {
  const { data } = await axiosInstance.get(BASE, { params });
  return data;
};

export const getFinishingPo = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/${id}`);
  return data;
};

export const updateFinishingPo = async (id, payload) => {
  const { data } = await axiosInstance.put(`${BASE}/${id}`, payload);
  return data;
};

/** Submit, refer back or cancel: `payload` carries the PO's current `version` and the `reason`. */
export const changeFinishingPoStatus = async (id, action, payload = {}) => {
  return sendProductionPoCommand(BASE, id, action, payload);
};

export const getFinishingPosByOrder = async (orderId) => {
  const { data } = await axiosInstance.get(`${BASE}/by-order/${orderId}`);
  return data || [];
};

export const generateFinishingPos = async (payload) => {
  const { data } = await axiosInstance.post(`${BASE}/generate`, payload);
  return data || [];
};
