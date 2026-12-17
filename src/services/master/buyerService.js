import axiosInstance from '../core/axiosInstance';

const ENDPOINTS = {
  BUYERS: '/buyers',
};

/**
 * Get all buyers
 */
export const getBuyers = async ({ includeInactive = false } = {}) => {
  // The Buyer master asks for inactive buyers too, so a deactivated buyer can be found and activated
  // again (U290); pickers keep to active buyers. The API answers active buyers only until it reads the flag.
  const response = await axiosInstance.get(ENDPOINTS.BUYERS, includeInactive ? { params: { includeInactive: true } } : undefined);
  return response.data ?? response;
};

/**
 * Get buyer by ID
 */
export const getBuyerById = async (id) => {
  const response = await axiosInstance.get(`${ENDPOINTS.BUYERS}/${id}`);
  return response.data ?? response;
};

/**
 * Create a new buyer (POST)
 */
export const createBuyer = async (data) => {
  const response = await axiosInstance.post(ENDPOINTS.BUYERS, { ...data, active: true });
  return response.data ?? response;
};


/**
 * Update an existing buyer (POST with id in body)
 */
export const updateBuyer = async (data) => {
  const response = await axiosInstance.post(ENDPOINTS.BUYERS, data);
  return response.data ?? response;
};

/**
 * Delete buyer (soft delete via DELETE /{id}; backend sets active=false).
 * POSTing a partial {id, active:false} body to the create endpoint triggers a
 * 409 REFERENCE_CONSTRAINT, so use the dedicated DELETE endpoint instead.
 */
export const deleteBuyer = async (id) => {
  const response = await axiosInstance.delete(`${ENDPOINTS.BUYERS}/${id}`);
  return response.data ?? response;
};
