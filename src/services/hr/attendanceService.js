import axiosInstance from '../core/axiosInstance';

const BASE_URL = '/hr/attendance';

/**
 * Mark attendance for a single employee.
 * POST /api/v1/hr/attendance
 */
export const markAttendance = async (data) => {
  const response = await axiosInstance.post(BASE_URL, data);
  return response.data;
};

/**
 * Bulk mark attendance for multiple employees on a date.
 * POST /api/v1/hr/attendance/bulk
 */
export const bulkMarkAttendance = async (data) => {
  const response = await axiosInstance.post(`${BASE_URL}/bulk`, data);
  return response.data;
};

/**
 * Get attendance calendar for an employee for a given month/year.
 * GET /api/v1/hr/attendance/calendar?employeeId=&year=&month=
 */
export const getAttendanceCalendar = async (employeeId, year, month) => {
  const response = await axiosInstance.get(`${BASE_URL}/calendar`, {
    params: { employeeId, year, month },
  });
  return response.data;
};

/**
 * Get all attendance records for a specific date and optional unit.
 * GET /api/v1/hr/attendance/by-date?date=&unitId=
 */
export const getAttendanceByDate = async (date, unitId) => {
  const params = { date };
  if (unitId) params.unitId = unitId;
  const response = await axiosInstance.get(`${BASE_URL}/by-date`, { params });
  return response.data;
};

/**
 * Lock attendance for a month (prevent further edits).
 * POST /api/v1/hr/attendance/lock?unitId=&month=&year=
 *
 * The API takes query parameters, not a body. This previously POSTed a JSON
 * body, so the call always failed with "Required request parameter 'unitId'
 * is not present".
 */
export const lockAttendanceMonth = async ({ unitId, month, year }) => {
  const response = await axiosInstance.post(`${BASE_URL}/lock`, null, {
    params: { unitId, month, year },
  });
  return response.data;
};

/**
 * Unlock attendance for a month (allow edits again).
 * POST /api/v1/hr/attendance/unlock?unitId=&month=&year=
 */
export const unlockAttendanceMonth = async ({ unitId, month, year }) => {
  const response = await axiosInstance.post(`${BASE_URL}/unlock`, null, {
    params: { unitId, month, year },
  });
  return response.data;
};

/**
 * Attendance totals for one employee over any range.
 * GET /api/v1/hr/attendance/summary?employeeId=&fromDate=&toDate=
 */
export const getAttendanceSummary = async (employeeId, fromDate, toDate) => {
  const response = await axiosInstance.get(`${BASE_URL}/summary`, {
    params: { employeeId, fromDate, toDate },
  });
  return response.data;
};

// ----- spreadsheet import -----

/**
 * Downloads a workbook pre-filled with the unit's active employees.
 * GET /api/v1/hr/attendance/import/template
 */
export const downloadAttendanceTemplate = async ({ unitId, periodFrom, periodTo }) => {
  const response = await axiosInstance.get(`${BASE_URL}/import/template`, {
    params: { unitId, periodFrom, periodTo },
    responseType: 'blob',
  });
  return response.data;
};

/**
 * Uploads a file for validation. Nothing is written by this call.
 * POST /api/v1/hr/attendance/import/parse
 */
export const parseAttendanceFile = async ({ file, unitId, periodFrom, periodTo, year, month }) => {
  const formData = new FormData();
  formData.append('file', file);

  // year and month are what the file is FILED under. Sent together with the period so the
  // archive and the rows cannot end up describing different months.
  const response = await axiosInstance.post(`${BASE_URL}/import/parse`, formData, {
    params: { unitId, periodFrom, periodTo, year, month },
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

/**
 * Writes the reviewed rows.
 * POST /api/v1/hr/attendance/import/commit
 */
export const commitAttendanceImport = async (rows, overwriteExisting = false) => {
  const response = await axiosInstance.post(`${BASE_URL}/import/commit`, rows, {
    params: { overwriteExisting },
  });
  return response.data;
};

/** Saves a blob the browser has already received (shared helper, re-exported for existing callers). */
export { triggerBrowserDownload } from '../../utils/download';

/**
 * Lock state for a unit-month.
 * GET /api/v1/hr/attendance/lock?unitId=&month=&year=
 *
 * Returns an unlocked shape when the period has never been locked, so callers
 * get an answer rather than a 404.
 */
export const getAttendanceLock = async (unitId, month, year) => {
  const response = await axiosInstance.get(`${BASE_URL}/lock`, {
    params: { unitId, month, year },
  });
  return response.data;
};

/**
 * Every employee-day of one scope, marked or not.
 * GET /api/v1/hr/attendance/rows?unitId=&employeeId=&from=&to=
 *
 * Two scopes, one call: pass employeeId for that employee across the period, or leave it
 * out for the unit's roll over it. A day nobody has marked comes back as a blank row, so
 * the grid has something to type into.
 */
export const getAttendanceRows = async ({ unitId, employeeId, from, to }) => {
  const response = await axiosInstance.get(`${BASE_URL}/rows`, {
    params: { unitId, employeeId: employeeId ?? undefined, from, to },
  });
  return response.data;
};

/**
 * The rows as the punches make them, without writing anything.
 * POST /api/v1/hr/attendance/derive?unitId=
 *
 * The grid calls this as a punch is edited so a day re-decides itself wherever it is
 * changed. Same answer the file gets, from the same rule, which is the only way the two
 * can be guaranteed to agree. Comes back in the parse shape: rows, plus issues keyed to
 * them by employee and date.
 */
export const deriveAttendanceRows = async (unitId, rows) => {
  const response = await axiosInstance.post(`${BASE_URL}/derive`, rows, { params: { unitId } });
  return response.data;
};

/**
 * What a unit has on file, newest month first.
 * GET /api/v1/hr/attendance/reports?unitId=&year=
 */
export const getAttendanceReports = async (unitId, year) => {
  const response = await axiosInstance.get(`${BASE_URL}/reports`, { params: { unitId, year } });
  return response.data;
};

/**
 * Forgets a month's file.
 *
 * The archive only: the attendance already saved from it stays exactly as it is.
 */
export const deleteAttendanceReport = async (id) => {
  await axiosInstance.delete(`${BASE_URL}/reports/${id}`);
};

/**
 * The file a unit's month already holds, or null when it holds none.
 * GET /api/v1/hr/attendance/reports/current?unitId=&year=&month=
 *
 * Asked before reading, so the screen can name what it is about to replace.
 */
export const getCurrentAttendanceReport = async (unitId, year, month) => {
  const response = await axiosInstance.get(`${BASE_URL}/reports/current`, {
    params: { unitId, year, month },
  });
  // 204 when the month is empty: axios gives back an empty string, not an object.
  return response.data || null;
};
