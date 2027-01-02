import dayjs from 'dayjs';
import { searchEmployees } from '../../../services/hr/employeeService';

export const DATE = 'YYYY-MM-DD';

/**
 * One employee-day.
 *
 * <p>The working set is keyed by it, which is the whole trick of the entry screen: a row read
 * from a file and a row read from the database are the same row, so one can replace the other
 * without anybody deciding which list is in charge.</p>
 */
export const keyOf = (row) => `${row.employeeId}|${row.attendanceDate}`;

/** Only the fields the API knows: the screen's own bookkeeping must not reach the request body. */
export const forServer = (row) => ({
  id: row.id ?? null,
  employeeId: row.employeeId,
  attendanceDate: row.attendanceDate,
  status: row.status,
  inTime: row.inTime || null,
  outTime: row.outTime || null,
  otHours: row.otHours ?? null,
  halfDaySession: row.halfDaySession || null,
  leaveTypeId: row.leaveTypeId ?? null,
  remarks: row.remarks || null,
  source: row.source || 'MANUAL',
});

/** Every active employee of the unit, page by page, so no cap leaves anyone out of the picker. */
export const rollOf = async (unitId) => {
  const all = [];
  for (let page = 0; page < 50; page += 1) {
    const result = await searchEmployees({ unitId, status: 'ACTIVE', page, size: 500 });
    all.push(...result.content);
    if (result.last !== false || result.content.length < 500) break;
  }
  return all;
};

/**
 * Every calendar month a span touches.
 *
 * <p>Locking is per month and a period can cross one, so the screen shows a lock for each rather
 * than picking whichever month the range happens to start in.</p>
 */
export const monthsIn = (from, to) => {
  if (!from || !to) return [];
  const out = [];
  let cursor = dayjs(from).startOf('month');
  const last = dayjs(to).startOf('month');
  while (cursor.isBefore(last) || cursor.isSame(last)) {
    out.push({ month: cursor.month() + 1, year: cursor.year(), label: cursor.format('MMMM YYYY') });
    cursor = cursor.add(1, 'month');
  }
  return out;
};

/** The months a report or a listing is chosen by. Shared, so the two bars cannot drift apart. */
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
].map((label, i) => ({ value: i + 1, label }));

/** A window around this year: reports arrive late, and a past month is sometimes re-read. */
export const YEARS = (() => {
  const now = dayjs().year();
  return Array.from({ length: 7 }, (_, i) => now + 1 - i)
    .map((y) => ({ value: y, label: String(y) }));
})();

/** The first and last day of a month, as the API wants them. */
export const monthSpan = (year, month) => {
  const start = dayjs().year(year).month(month - 1).startOf('month');
  return { from: start.format(DATE), to: start.endOf('month').format(DATE) };
};
