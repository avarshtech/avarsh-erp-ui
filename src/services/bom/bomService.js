import axiosInstance from '../core/axiosInstance';

const BASE_URL = '/boms';

export const searchBoms = async (params = {}) => {
  const response = await axiosInstance.get(BASE_URL, { params });
  return response.data;
};

/**
 * The generic template a new BOM opens with: Fabric, then Trims components, in order.
 * @returns {Promise<Array<{code: string, section: 'FABRIC'|'TRIMS', seq: number, name: string}>>}
 */
export const getTemplateComponents = async (config = {}) => {
  const response = await axiosInstance.get(`${BASE_URL}/template-components`, config);
  return response.data;
};

export const getBomById = async (id) => {
  const response = await axiosInstance.get(`${BASE_URL}/${id}`);
  return response.data;
};

export const createBom = async (data) => {
  const response = await axiosInstance.post(BASE_URL, data);
  return response.data;
};

export const updateBom = async (id, data) => {
  const response = await axiosInstance.put(`${BASE_URL}/${id}`, data);
  return response.data;
};

export const deleteBom = async (id) => {
  const response = await axiosInstance.delete(`${BASE_URL}/${id}`);
  return response.data;
};

/**
 * Releases a BOM: it becomes CREATED, ready for POs. POST /boms/{id}/release.
 * @param {number} id - BOM ID
 * @param {number} version - The version the screen last read (a stale one is a 409)
 * @returns {Promise<Object>} BomDTO as stored, with its new version
 */
export const releaseBom = async (id, version) => {
  const response = await axiosInstance.post(`${BASE_URL}/${id}/release`, { version });
  return response.data;
};

/**
 * Reopens a BOM as a DRAFT. POST /boms/{id}/reopen.
 * @param {number} id - BOM ID
 * @param {number} version - The version the screen last read (a stale one is a 409)
 * @returns {Promise<Object>} BomDTO as stored, with its new version
 */
export const reopenBom = async (id, version) => {
  const response = await axiosInstance.post(`${BASE_URL}/${id}/reopen`, { version });
  return response.data;
};

/**
 * Get BOM by order number. Used by PO module for Regular/Combined POs, and by the BOM form to
 * find an order's existing BOM.
 * @param {string} orderNo - Order number to look up
 * @param {object} [config] - extra axios request config, e.g. { silent: true }
 * @returns {Promise<Object>} BomDTO with lines
 */
export const getBomByOrderNo = async (orderNo, config = {}) => {
  // `config` is merged into the request, e.g. { silent: true } for a lookup whose 404 (no BOM
  // for this order) is an expected answer rather than an error to toast.
  const response = await axiosInstance.get(`${BASE_URL}/by-order-no`, { ...config, params: { orderNo } });
  return response.data;
};

/**
 * Get the 5 most recently created (CREATED status) BOMs, for suggestion dropdowns.
 * @returns {Promise<Array>} BomRecentDTO[]
 */
export const getRecentBoms = async (config = {}) => {
  // `config` carries request options such as { silent: true } for a suggestion read
  const response = await axiosInstance.get(`${BASE_URL}/recent`, config);
  return response.data;
};

/**
 * Update PO-generated flag on specific BOM lines.
 * Called by PO module when placing or cancelling a PO against BOM lines.
 * @param {number} bomId - BOM ID
 * @param {number[]} lineIds - Array of BOM line IDs to update
 * @param {boolean} poGenerated - true = lock (PO placed), false = unlock (PO cancelled)
 */
export const updateBomLinePoStatus = async (bomId, lineIds, poGenerated) => {
  const response = await axiosInstance.patch(`${BASE_URL}/${bomId}/lines/po-status`, { lineIds, poGenerated });
  return response.data;
};
