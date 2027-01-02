import axiosInstance from './axiosInstance';

// Report Definitions
export const getReportDefinitions = async (module) => {
  const params = module ? { module } : {};
  const response = await axiosInstance.get('/reports/definitions', { params });
  return response.data;
};

export const getReportDefinition = async (id) => {
  const response = await axiosInstance.get(`/reports/definitions/${id}`);
  return response.data;
};

// Report Designer (admin) — blueprints carry column keys, never SQL
export const getReportCatalog = async () => {
  const response = await axiosInstance.get('/reports/catalog');
  return response.data;
};

export const createReportFromBlueprint = async (data) => {
  const response = await axiosInstance.post('/reports/definitions/from-blueprint', data);
  return response.data;
};

export const updateReportFromBlueprint = async (id, data) => {
  const response = await axiosInstance.put(`/reports/definitions/${id}/from-blueprint`, data);
  return response.data;
};

export const deleteReportDefinition = async (id) => {
  const response = await axiosInstance.delete(`/reports/definitions/${id}`);
  return response.data;
};

// Report Execution. `config` takes axios request options, e.g. `{ silent: true }` for a caller that reports the failure itself.
export const executeReport = async (params, config = {}) => {
  const response = await axiosInstance.post('/reports/execute', params, config);
  return response.data;
};

// Filter Options
export const getFilterOptions = async (reportDefId, filterCode) => {
  const response = await axiosInstance.get(`/reports/filters/${reportDefId}/${filterCode}/options`);
  return response.data;
};

// Export: the file, and the response headers that say whether it stopped at the row cap
// (X-Export-*, read by exportCutOf in pages/reports/reportExport.js)
export const exportReport = async (params) => {
  const response = await axiosInstance.post('/reports/export', params, { responseType: 'blob' });
  return { blob: response.data, headers: response.headers };
};

// Saved Reports
export const getSavedReports = async () => {
  const response = await axiosInstance.get('/reports/saved');
  return response.data;
};

export const saveReport = async (data) => {
  const response = await axiosInstance.post('/reports/saved', data);
  return response.data;
};

export const updateSavedReport = async (id, data) => {
  const response = await axiosInstance.put(`/reports/saved/${id}`, data);
  return response.data;
};

export const deleteSavedReport = async (id) => {
  const response = await axiosInstance.delete(`/reports/saved/${id}`);
  return response.data;
};

// AI Chat
export const aiChat = async (data) => {
  const response = await axiosInstance.post('/reports/ai/chat', data);
  const body = response.data || {};
  // The API (AiChatResponse) sends naturalLanguageAnswer and generatedSql; the chat reads answer and sql
  return { ...body, answer: body.answer ?? body.naturalLanguageAnswer, sql: body.sql ?? body.generatedSql };
};

// Execution Log
export const getExecutionLog = async (params) => {
  const response = await axiosInstance.get('/reports/execution-log', { params });
  return response.data;
};
