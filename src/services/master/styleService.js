/**
 * Style Master API Service
 * Contains all API methods for Style CRUD operations.
 */

import axiosInstance from '../core/axiosInstance';

const ENDPOINTS = {
  STYLES: '/styles',
};

/**
 * Create or update a style.
 * POST /api/v1/styles (id in body = update, null = create)
 * @param {Object} data - StyleRequest { id?, styleNo, garmentName, buyerId, season?, description?, isActive? }
 * @returns {Promise<Object>} StyleDTO
 */
export const saveStyle = async (data) => {
  const response = await axiosInstance.post(ENDPOINTS.STYLES, data);
  return response.data;
};

/**
 * Get all styles: active ones, or with `includeInactive` the inactive ones too.
 * GET /api/v1/styles[?includeInactive=true]
 * The Style master asks for the inactive ones so a style switched off can be found and switched back
 * on (U291); pickers keep to active styles. The API honours the flag on the list and the paged list (U288).
 * @param {{ includeInactive?: boolean }} [options]
 * @returns {Promise<Array>} StyleDTO[]
 */
export const getStyles = async ({ includeInactive = false } = {}) => {
  const response = await axiosInstance.get(ENDPOINTS.STYLES, includeInactive ? { params: { includeInactive: true } } : undefined);
  return response.data ?? [];
};

/**
 * Get a style by ID.
 * GET /api/v1/styles/{id}
 * @param {number|string} id - Style ID
 * @returns {Promise<Object>} StyleDTO
 */
export const getStyleById = async (id) => {
  const response = await axiosInstance.get(`${ENDPOINTS.STYLES}/${id}`);
  return response.data;
};

/**
 * Delete a style.
 * DELETE /api/v1/styles/{id}
 * @param {number|string} id - Style ID
 * @returns {Promise<void>}
 */
export const deleteStyle = async (id, config) => {
  // `config` carries request options such as `{ silent: true }`: the Style master explains a 409 itself (U288)
  await axiosInstance.delete(`${ENDPOINTS.STYLES}/${id}`, config);
};

/**
 * Get styles filtered by buyer ID.
 * GET /api/v1/styles/buyer/{buyerId}
 * @param {number|string} buyerId - Buyer ID
 * @returns {Promise<Array>} StyleDTO[]
 */
export const getStylesByBuyerId = async (buyerId) => {
  if (!buyerId) return [];
  const response = await axiosInstance.get(`${ENDPOINTS.STYLES}/buyer/${buyerId}`);
  return response.data ?? [];
};
