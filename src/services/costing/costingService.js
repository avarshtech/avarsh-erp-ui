/**
 * Costing Service — Real API Integration
 * All endpoints follow the backend Swagger spec (CostSheetController).
 * Uses the same exported function names so frontend components work without import changes.
 */

import axiosInstance, { upload } from '../core/axiosInstance';
import { inertBlob } from '../../utils/inertBlob';

/** The AI consumption read waits up to 150 s on the server; the client waits a little longer. */
const CONSUMPTION_AI_TIMEOUT_MS = 180000;

const ENDPOINTS = {
  COST_SHEETS: '/cost-sheets',
  EXCHANGE_RATES: '/exchange-rates',
};

// ==================== CRUD OPERATIONS ====================

/**
 * Search cost sheets with filters and pagination.
 * GET /api/v1/cost-sheets/search?search=&status=&buyerId=&season=&dateFrom=&dateTo=&page=&size=&sort=&direction=
 * @param {Object} params - CostSheetSearchRequest query parameters
 * @returns {Promise<Object>} PaginatedResponseCostSheetResponse { content, totalElements, totalPages, pageNumber, pageSize, last }
 */
export const searchCostSheets = async (params = {}) => {
  const queryParams = new URLSearchParams();
  if (params.search) queryParams.append('search', params.search);
  if (params.status) queryParams.append('status', params.status);
  if (params.buyerId) queryParams.append('buyerId', params.buyerId);
  if (params.season) queryParams.append('season', params.season);
  if (params.dateFrom) queryParams.append('dateFrom', params.dateFrom);
  if (params.dateTo) queryParams.append('dateTo', params.dateTo);
  if (params.page !== undefined) queryParams.append('page', params.page);
  if (params.size !== undefined) queryParams.append('size', params.size);
  if (params.sort) queryParams.append('sort', params.sort);
  if (params.direction) queryParams.append('direction', params.direction);

  const queryString = queryParams.toString();
  const url = `${ENDPOINTS.COST_SHEETS}/search${queryString ? `?${queryString}` : ''}`;
  const response = await axiosInstance.get(url);
  const data = response.data;

  // Normalize pagination fields for frontend compatibility
  return {
    content: data.content || [],
    totalElements: data.totalElements || 0,
    totalPages: data.totalPages || 0,
    size: data.pageSize ?? data.size ?? 25,
    number: data.pageNumber ?? data.number ?? 0,
    last: data.last,
  };
};

/**
 * Get a cost sheet by ID (includes full detail with history).
 * GET /api/v1/cost-sheets/{id}
 * @param {number|string} id - Cost sheet ID
 * @returns {Promise<Object>} CostSheetResponse
 */
export const getCostSheetById = async (id) => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/${id}`);
  return response.data;
};

/**
 * Get a cost sheet by its human-readable costing ID (e.g. CST/25-26/1001).
 * GET /api/v1/cost-sheets/costing-id/{costingId}
 * @param {string} costingId - Costing ID string
 * @returns {Promise<Object>} CostSheetResponse
 */
export const getCostSheetByCostingId = async (costingId) => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/by-costing-id`, {
    params: { costingId },
  });
  return response.data;
};

/**
 * Get the 5 most recently created (Approved status) cost sheets, for suggestion dropdowns.
 * GET /api/v1/cost-sheets/recent
 */
export const getRecentCostSheets = async (config = {}) => {
  // `config` carries request options such as { silent: true } for a suggestion read
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/recent`, config);
  return response.data;
};

/**
 * Create a new cost sheet.
 * POST /api/v1/cost-sheets (no id in body)
 * @param {Object} data - CostSheetRequest payload
 * @returns {Promise<Object>} CostSheetResponse
 */
export const createCostSheet = async (data) => {
  const { id, costingId, createdAt, updatedAt, history, ...payload } = data;
  const response = await axiosInstance.post(ENDPOINTS.COST_SHEETS, payload);
  return response.data;
};

/**
 * Update an existing cost sheet.
 * POST /api/v1/cost-sheets (id in body = update)
 * @param {number|string} id - Cost sheet ID
 * @param {Object} data - CostSheetRequest payload (partial or full)
 * @returns {Promise<Object>} CostSheetResponse
 */
export const updateCostSheet = async (id, data) => {
  const payload = { id: Number(id), ...data };
  const response = await axiosInstance.post(ENDPOINTS.COST_SHEETS, payload);
  return response.data;
};

/**
 * Autosave an existing Draft while the user types.
 * POST /api/v1/cost-sheets?autosave=true — no WhatsApp message, no feed row. Silent: the
 * sheet shows its own "autosave paused" state; a version conflict still raises the dialog.
 */
export const autosaveCostSheet = async (id, data) => {
  const payload = { id: Number(id), ...data };
  const response = await axiosInstance.post(ENDPOINTS.COST_SHEETS, payload, { params: { autosave: true }, silent: true });
  return response.data;
};

/**
 * Send an existing Draft or Rejected cost sheet for approval, as it was last saved. Approved
 * at once when no approval flow is configured.
 * POST /api/v1/cost-sheets/{id}/submit
 * @param {number|string} id - Cost sheet ID
 * @param {number} version - The version the screen last read (a stale one is a 409)
 * @returns {Promise<Object>} CostSheetResponse
 */
export const submitCostSheet = async (id, version) => {
  const response = await axiosInstance.post(`${ENDPOINTS.COST_SHEETS}/${id}/submit`, { version });
  return response.data;
};

/**
 * Take a submitted (Final) cost sheet back to Draft for revision, rows kept; its pending
 * approval request is cancelled and the reason kept in the history.
 * POST /api/v1/cost-sheets/{id}/withdraw
 * @param {number|string} id - Cost sheet ID
 * @param {number} version - The version the screen last read (a stale one is a 409)
 * @param {string} reason - Why, 1 to 500 characters
 * @returns {Promise<Object>} CostSheetResponse
 */
export const withdrawCostSheet = async (id, version, reason) => {
  const response = await axiosInstance.post(`${ENDPOINTS.COST_SHEETS}/${id}/withdraw`, { version, reason });
  return response.data;
};

/**
 * Approve a cost sheet. Routed through the centralized approval engine when a
 * flow is configured; applied directly otherwise.
 * PUT /api/v1/cost-sheets/{id}/approve
 * @param {number|string} id - Cost sheet ID
 * @param {string} [comments] - Optional approval comment
 * @returns {Promise<Object>} CostSheetResponse
 */
export const approveCostSheet = async (id, comments) => {
  const response = await axiosInstance.put(`${ENDPOINTS.COST_SHEETS}/${id}/approve`, { comments });
  return response.data;
};

/**
 * Reject a cost sheet. Routed through the centralized approval engine when a
 * flow is configured; applied directly otherwise.
 * PUT /api/v1/cost-sheets/{id}/reject
 * @param {number|string} id - Cost sheet ID
 * @param {string} reason - Rejection reason
 * @returns {Promise<Object>} CostSheetResponse
 */
export const rejectCostSheet = async (id, reason) => {
  const response = await axiosInstance.put(`${ENDPOINTS.COST_SHEETS}/${id}/reject`, { comments: reason });
  return response.data;
};

/**
 * Revert the approval on an Approved cost sheet, sending it back to Draft so it
 * can be edited. Rejected by the API (409) once an order has been raised against
 * the costing id.
 * PUT /api/v1/cost-sheets/{id}/revert-approval
 * @param {number|string} id - Cost sheet ID
 * @param {string} reason - Why the approval is being reverted (required)
 * @returns {Promise<Object>} CostSheetResponse
 */
export const revertCostSheetApproval = async (id, reason) => {
  const response = await axiosInstance.put(
    `${ENDPOINTS.COST_SHEETS}/${id}/revert-approval`, { comments: reason });
  return response.data;
};

/**
 * Delete a cost sheet (Draft status only).
 * DELETE /api/v1/cost-sheets/{id}
 * @param {number|string} id - Cost sheet ID
 * @returns {Promise<void>}
 */
export const deleteCostSheet = async (id) => {
  await axiosInstance.delete(`${ENDPOINTS.COST_SHEETS}/${id}`);
};

/**
 * Duplicate a cost sheet as a new Draft.
 * POST /api/v1/cost-sheets/{id}/duplicate
 * @param {number|string} id - Source cost sheet ID
 * @returns {Promise<Object>} CostSheetResponse (the new duplicate)
 */
export const duplicateCostSheet = async (id) => {
  const response = await axiosInstance.post(`${ENDPOINTS.COST_SHEETS}/${id}/duplicate`);
  return response.data;
};

// ==================== HISTORY ====================

/**
 * Get revision history for a cost sheet.
 * GET /api/v1/cost-sheets/{id}/history
 * @param {number|string} id - Cost sheet ID
 * @returns {Promise<Array>} HistoryEntryDTO[]
 */
export const getCostSheetHistory = async (id) => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/${id}/history`);
  return response.data ?? [];
};

// ==================== PAST PRICES ====================

// ==================== SUMMARIES ====================

/**
 * Get all cost sheet summaries for comparison dropdown (minimal data).
 * GET /api/v1/cost-sheets/summaries
 * @returns {Promise<Array>} CostSheetSummaryDTO[]
 */
export const getAllCostSheetSummaries = async () => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/summaries`);
  return response.data ?? [];
};

// ==================== EXCHANGE RATES ====================

/**
 * Get today's exchange rate between two currencies.
 * Tries the backend first, then falls back to the free open ExchangeRate-API.
 * @param {string} fromCurrency - Source currency code (e.g. 'USD')
 * @param {string} toCurrency - Target currency code (e.g. 'INR')
 * @returns {Promise<number>} Exchange rate value
 */
export const getTodaysRate = async (fromCurrency, toCurrency) => {
  if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) return 1;

  // Try live open exchange rate API first for up-to-date rates
  try {
    const res = await fetch(
      `https://open.er-api.com/v6/latest/${fromCurrency}`
    );
    const data = await res.json();
    if (data?.result === 'success' && data.rates?.[toCurrency]) {
      return data.rates[toCurrency];
    }
  } catch {
    // Open API unavailable — fall through to backend
  }

  // Fallback: backend exchange rate
  try {
    const response = await axiosInstance.get(`${ENDPOINTS.EXCHANGE_RATES}/today`, {
      params: { from: fromCurrency, to: toCurrency },
    });
    if (response.data?.rate) return response.data.rate;
  } catch {
    // Backend also unavailable
  }

  return 1;
};

// ==================== CONSUMPTION CALCULATION ====================

/**
 * Calculate fabric consumption per size from a measurement chart + optional techpack.
 * AI uses industry-standard formulas:
 *   Knits → L × W × NOP × GSM / 10000 per panel → kg
 *   Woven → panel area / fabric width / marker efficiency → meters
 * POST /api/v1/cost-sheets/calculate-consumption (multipart/form-data)
 * @param {File} measurementChart - Size spec image (PNG/JPG) or PDF
 * @param {File|null} [techpack] - Optional techpack PDF (improves GSM/classification accuracy)
 * @returns {Promise<Object>} ConsumptionExtractionDTO
 */
export const calculateConsumption = async (measurementChart, techpack = null) => {
  const formData = new FormData();
  formData.append('measurementChart', measurementChart);
  if (techpack) formData.append('techpack', techpack);
  // The server gives the AI up to 150 s for a chart plus a long tech pack; the default 60 s
  // timeout gave up first and called a slow answer a network error. Same as the AI draft call.
  const { data } = await axiosInstance.post(`${ENDPOINTS.COST_SHEETS}/calculate-consumption`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }, timeout: CONSUMPTION_AI_TIMEOUT_MS,
  });
  return data;
};

// ==================== ATTACHMENTS (Generic File Storage) ====================

/**
 * Batch upload categorized file attachments for a cost sheet.
 * Sends all files in a single network request.
 * POST /api/v1/files/upload-batch (multipart/form-data)
 * @param {number|string} costSheetId - Cost sheet ID
 * @param {Array<{file: File, category: string}>} items - Files with their categories
 * @param {Function} [onProgress] - Optional upload progress callback
 * @returns {Promise<Array>} FileStorageDTO[]
 */
export const uploadAttachmentsBatch = async (costSheetId, items, onProgress) => {
  if (!items.length) return [];
  const formData = new FormData();
  formData.append('module', 'COSTING');
  formData.append('entity', 'COST_SHEET');
  formData.append('entityId', costSheetId);
  items.forEach(({ file, category }) => {
    formData.append('files', file);
    formData.append('fileCategories', category);
  });
  return upload('/files/upload-batch', formData, onProgress);
};

/**
 * Get all attachments for a cost sheet, grouped by category.
 * GET /api/v1/files/entity/COST_SHEET/{costSheetId}
 * @param {number|string} costSheetId - Cost sheet ID
 * @returns {Promise<Array>} FileStorageDTO[]
 */
export const getAttachments = async (costSheetId, config = {}) => {
  const response = await axiosInstance.get(`/files/entity/COST_SHEET/${costSheetId}`, config);
  return response.data ?? [];
};

/**
 * Download an attachment file.
 * GET /api/v1/files/download/{fileId}
 * @param {string} fileId - File UUID
 * @returns {Promise<Blob>} File binary data
 */
export const downloadAttachment = async (fileId, config = {}) => {
  // A thumbnail read passes { silent: true }: it shows a placeholder when the file is gone
  const response = await axiosInstance.get(
    `/files/download/${fileId}`,
    { ...config, responseType: 'blob' }
  );
  // The sheet previews this blob in a new window, in this app's origin (review U077).
  return inertBlob(response.data);
};

/**
 * Delete an attachment (soft delete).
 * DELETE /api/v1/files/{fileId}
 * @param {string} fileId - File UUID
 * @returns {Promise<void>}
 */
export const deleteAttachment = async (fileId) => {
  await axiosInstance.delete(`/files/${fileId}`);
};

// ==================== SCENARIOS ====================

export const getScenarios = async (costSheetId) => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/${costSheetId}/scenarios`);
  return response.data ?? [];
};

// ==================== TEMPLATES ====================

export const getTemplates = async () => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/templates`);
  return response.data ?? [];
};

export const getTemplateById = async (id) => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/templates/${id}`);
  return response.data;
};

export const saveTemplate = async (data) => {
  const response = await axiosInstance.post(`${ENDPOINTS.COST_SHEETS}/templates`, data);
  return response.data;
};

export const deleteTemplate = async (id) => {
  await axiosInstance.delete(`${ENDPOINTS.COST_SHEETS}/templates/${id}`);
};

// ==================== BOM IMPORT ====================

export const getBomsByStyleId = async (styleId) => {
  const response = await axiosInstance.get(`/boms/by-style/${styleId}`);
  return response.data ?? [];
};

// ==================== BUYER PRICE TREND ====================

export const getBuyerPriceTrend = async (buyerId) => {
  const response = await axiosInstance.get(`${ENDPOINTS.COST_SHEETS}/buyer-price-trend`, {
    params: { buyerId },
  });
  return response.data ?? [];
};
