/** Work Order Print and Trims Card API (CR-WOP-001, erp-purchase /work-order-documents). */
import axiosInstance from '../../core/axiosInstance';
import { inertBlob } from '../../../utils/inertBlob';

const BASE = '/work-order-documents';
const REV = `${BASE}/revisions`;
const ref = (lineRef) => encodeURIComponent(lineRef);
const get = async (url, params) => (await axiosInstance.get(url, { params })).data;
const post = async (url, body) => (await axiosInstance.post(url, body ?? {})).data;
const put = async (url, body) => (await axiosInstance.put(url, body)).data;

/** S1: one row per document, server-paged ({ content, totalElements }). */
export const listWoDocs = (params = {}) => get(BASE, params);

/** S2: the Work Order's live data, readiness per document and the two document cards. */
export const getWoDocWorkspace = (workOrderId) => get(`${BASE}/work-orders/${workOrderId}`);

/** S3: the readiness check for one document type (WORK_ORDER_PRINT or TRIMS_CARD). */
export const validateWoDoc = (workOrderId, docType) => post(`${BASE}/work-orders/${workOrderId}/${docType}/validate`);

/** Generate a draft, or refresh the working draft: { printOptions, warningReasons, revisionReason, imageChoices }. */
export const generateWoDoc = (workOrderId, docType, body) => post(`${BASE}/work-orders/${workOrderId}/${docType}/generate`, body);

export const getWoDocRevisions = (documentId) => get(`${BASE}/${documentId}/revisions`);
export const compareWoDocRevisions = (documentId, from, to) => get(`${BASE}/${documentId}/compare`, { from, to });
export const getWoDocChangeFlags = (documentId) => get(`${BASE}/${documentId}/change-flags`);
export const getWoDocRevision = (revisionId) => get(`${REV}/${revisionId}`);

/** The revision as a PDF blob. mode: preview, download, print or status (an issued revision with today's status). */
export const fetchWoDocPdf = async (revisionId, mode = 'preview') => {
  const response = await axiosInstance.get(`${REV}/${revisionId}/pdf`, { params: { mode }, responseType: 'blob' });
  return inertBlob(response.data);
};

/** A workflow step: submit, check, approve, reject, withdraw, issue or acknowledge. */
export const woDocStep = (revisionId, step, body) => post(`${REV}/${revisionId}/${step}`, body);

export const getWoDocImageOptions = (revisionId, lineRef) => get(`${REV}/${revisionId}/images/${ref(lineRef)}/options`);
export const chooseWoDocImage = (revisionId, lineRef, fileId) => put(`${REV}/${revisionId}/images/${ref(lineRef)}`, { fileId });

/** A fabric line's consumption overridden with a reason; a null value clears the override. */
export const overrideWoDocConsumption = (revisionId, lineRef, value, reason) =>
  put(`${REV}/${revisionId}/consumption-overrides/${ref(lineRef)}`, { value, reason });

/** S8: { DEFAULT: settings, 'BUYER:<id>': overrides }. Saving is a superuser's. */
export const getWoDocSettings = () => get(`${BASE}/settings`);
export const getWoDocSettingsDefaults = () => get(`${BASE}/settings/defaults`);
/** Every readiness rule: { code, title, applies: BOTH|WOP|TC, defaultSeverity }. */
export const getWoDocRules = () => get(`${BASE}/settings/rules`);
export const saveWoDocCompanySettings = (settings) => put(`${BASE}/settings`, settings);
export const saveWoDocBuyerSettings = (buyerId, settings) => put(`${BASE}/settings/buyers/${buyerId}`, settings);
export const deleteWoDocBuyerSettings = async (buyerId) => {
  await axiosInstance.delete(`${BASE}/settings/buyers/${buyerId}`);
};
