import axiosInstance, { upload } from './axiosInstance';
import { inertBlob } from '../../utils/inertBlob';

/**
 * File Storage API Service
 * Centralized service for all file upload/download/delete operations.
 * Works with the backend /api/v1/files endpoints.
 */

const ENDPOINTS = {
  FILES: '/files',
  UPLOAD: '/files/upload',
  DOWNLOAD: '/files/download',
  METADATA: '/files/metadata',
  ENTITY: '/files/entity',
};

/**
 * Upload a file to GCS via the file storage API.
 *
 * @param {File} file - The file to upload
 * @param {Object} params - Upload parameters
 * @param {string} params.module - Module enum (ITEM_VARIANT, PURCHASE_ORDER, etc.)
 * @param {string} params.entity - Entity enum (ITEM_VARIANT, PO, etc.)
 * @param {number} [params.entityId] - Entity ID (optional for new entities)
 * @param {string} params.fileCategory - File category (IMAGE, DOCUMENT, PHOTO, etc.)
 * @param {string} [params.description] - Optional description
 * @param {Function} [onProgress] - Upload progress callback (percent: number)
 * @param {Object} [config] - Request options; { silent: true } for a caller that reports a failure itself
 * @returns {Promise<Object>} FileStorageDTO
 */
export const uploadFile = async (file, params, onProgress = null, config = {}) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('module', params.module);
  formData.append('entity', params.entity);
  if (params.entityId != null) formData.append('entityId', params.entityId);
  formData.append('fileCategory', params.fileCategory);
  if (params.description) formData.append('description', params.description);

  return upload(ENDPOINTS.UPLOAD, formData, onProgress, config);
};

/**
 * Soft-delete a file by its UUID.
 * @param {string} fileId - File UUID
 * @param {Object} [config] - Request options; { silent: true } for a caller that reports a failure itself
 * @returns {Promise<Object>} { success, message, fileId }
 */
export const deleteFile = async (fileId, config = {}) => {
  const response = await axiosInstance.delete(`${ENDPOINTS.FILES}/${fileId}`, config);
  return response.data;
};

/**
 * Get all active files for a specific entity.
 * @param {string} entity - Entity enum (ITEM_VARIANT, PO, etc.)
 * @param {number} entityId - Entity instance ID
 * @param {Object} [config] - Request options; a preview read that falls back to a
 *   placeholder passes { silent: true } so a failure does not toast (review U199)
 * @returns {Promise<Array>} List of FileStorageDTO
 */
export const getFilesByEntity = async (entity, entityId, config = {}) => {
  const response = await axiosInstance.get(`${ENDPOINTS.ENTITY}/${entity}/${entityId}`, config);
  return response.data;
};

/**
 * Download a file as a Blob (for preview / display).
 * Uses the axios instance so the auth token is included.
 * @param {string} fileId - File UUID
 * @returns {Promise<Blob>}
 */
export const downloadFileAsBlob = async (fileId, { silent = false } = {}) => {
  const response = await axiosInstance.get(`${ENDPOINTS.DOWNLOAD}/${fileId}`, {
    responseType: 'blob',
    // A caller that shows a placeholder when there is no file passes silent, so
    // the interceptor does not toast an error the caller has already handled.
    // A photo whose bytes are gone is not something to interrupt somebody over.
    silent,
  });
  // Callers show these blobs or open them in a new window, in this app's origin (review U077).
  return inertBlob(response.data);
};

/**
 * Get file metadata by UUID.
 * @param {string} fileId - File UUID
 * @returns {Promise<Object>} FileStorageDTO
 */
export const getFileMetadata = async (fileId) => {
  const response = await axiosInstance.get(`${ENDPOINTS.METADATA}/${fileId}`);
  return response.data;
};

/**
 * Save a stored file to disk under its original name.
 *
 * The download endpoint needs the auth header, so the browser cannot be pointed
 * at a URL — the bytes come back as a Blob and are handed to a throwaway anchor.
 * Throws on failure so the caller can toast in its own words.
 *
 * @param {Object} file - FileStorageDTO (needs `fileId`, uses `originalFilename`)
 */
export const downloadStoredFile = async (file) => {
  const blob = await downloadFileAsBlob(file.fileId);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.originalFilename || 'download';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke after a short delay so the browser can finalise the download
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export default {
  uploadFile,
  deleteFile,
  getFilesByEntity,
  downloadFileAsBlob,
  downloadStoredFile,
  getFileMetadata,
};
