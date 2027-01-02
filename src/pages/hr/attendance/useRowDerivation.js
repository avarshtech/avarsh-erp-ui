import { useState, useEffect, useCallback, useRef } from 'react';
import { deriveAttendanceRows } from '../../../services/hr/attendanceService';
import { hoursBetween } from './importReviewColumns';
import { keyOf } from './attendanceRows';

/** How long to wait after the last keystroke before asking the server what the day is now. */
const SETTLE_MS = 250;

/**
 * The working set of employee-days, and the rule that decides what each one is.
 *
 * <p>Derivation used to run only while a file was parsed, so a punch typed into the grid afterwards
 * never re-decided the day: a row edited to 13:01-18:05 went on reading Present because that is what
 * it had been. Editing now asks the server for the same answer the file gets, from the same rule.
 * A browser-side copy of it was the alternative and would have been a second set of pay rules -
 * shift midpoint, graces, permissions, leave - to keep in step with the Java one forever.</p>
 *
 * <p>A status the user picks by hand is theirs from then on. Having it snap back as they go on to
 * correct the times would be the screen arguing with somebody who has already overruled it.</p>
 */
export const useRowDerivation = (unitId) => {
  const [rowsByKey, setRowsByKey] = useState(() => new Map());
  const [issuesByKey, setIssuesByKey] = useState(() => new Map());

  // A mirror of the working set, so the debounced derive can read it without being rebuilt on
  // every keystroke and cancelling its own timer.
  const rowsRef = useRef(rowsByKey);
  useEffect(() => { rowsRef.current = rowsByKey; }, [rowsByKey]);

  const timer = useRef(null);
  const pending = useRef(new Set());

  const runDerive = useCallback(async () => {
    const keys = [...pending.current];
    pending.current.clear();
    if (!keys.length || !unitId) return;

    const payload = keys
      .map((k) => rowsRef.current.get(k))
      .filter(Boolean)
      .map((r) => ({
        employeeId: r.employeeId,
        attendanceDate: r.attendanceDate,
        inTime: r.inTime || null,
        outTime: r.outTime || null,
      }));
    if (!payload.length) return;

    try {
      const result = await deriveAttendanceRows(unitId, payload);
      setRowsByKey((prev) => {
        const next = new Map(prev);
        (result.rows ?? []).forEach((d) => {
          const current = next.get(keyOf(d));
          if (!current) return;
          next.set(keyOf(d), {
            ...current,
            totalHours: d.totalHours,
            ...(current._statusByHand ? {} : {
              status: d.status,
              halfDaySession: d.halfDaySession ?? null,
              leaveTypeId: d.leaveTypeId ?? null,
              leaveTypeName: d.leaveTypeName ?? null,
              otHours: d.otHours,
            }),
            _dirty: true,
          });
        });
        return next;
      });
      setIssuesByKey((prev) => {
        const next = new Map(prev);
        keys.forEach((k) => next.delete(k));
        (result.issues ?? []).forEach((issue) => {
          const row = (result.rows ?? []).find(
            (r) => r.employeeNo === issue.employeeNo
              && String(issue.message).includes(r.attendanceDate),
          );
          if (!row) return;
          const k = keyOf(row);
          next.set(k, [...(next.get(k) ?? []), issue]);
        });
        return next;
      });
    } catch {
      // axiosInstance already toasts the server's message; adding another here showed two.
    }
  }, [unitId]);

  useEffect(() => () => clearTimeout(timer.current), []);

  /** A correction to one visible row. Punch edits settle, then re-derive. */
  const editRow = useCallback((visibleIndex, patch, visible) => {
    const row = visible[visibleIndex];
    if (!row) return;
    const touchedPunches = 'inTime' in patch || 'outTime' in patch;

    setRowsByKey((prev) => {
      const next = new Map(prev);
      const merged = { ...next.get(keyOf(row)), ...patch, _dirty: true };
      // A row somebody has typed into is theirs, not the file's: the activity feed and
      // hr_attendance_daily.source should say marked, not imported.
      if (!patch._keepSource) merged.source = 'MANUAL';
      if ('status' in patch) merged._statusByHand = true;
      if (touchedPunches) merged.totalHours = hoursBetween(merged.inTime, merged.outTime);
      next.set(keyOf(row), merged);
      return next;
    });

    if (touchedPunches) {
      pending.current.add(keyOf(row));
      clearTimeout(timer.current);
      timer.current = setTimeout(runDerive, SETTLE_MS);
    }
  }, [runDerive]);

  return { rowsByKey, setRowsByKey, issuesByKey, setIssuesByKey, editRow };
};
