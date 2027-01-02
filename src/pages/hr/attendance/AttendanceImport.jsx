import { useState, useEffect, useCallback, useMemo } from 'react';
import { App, Button, Card, Table, Space, Radio, Select, Typography } from 'antd';
import { SaveOutlined, FolderOpenOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  commitAttendanceImport, getAttendanceRows,
  getAttendanceLock, lockAttendanceMonth, unlockAttendanceMonth,
} from '../../../services/hr/attendanceService';
import { getActiveUnits } from '../../../services/master/unitService';
import { getActiveLeaveTypes } from '../../../services/master/hrMasterService';
import { importReviewColumns } from './importReviewColumns';
import { useRowDerivation } from './useRowDerivation';
import AttendanceScopeBar from './AttendanceScopeBar';
import AttendanceParseSummary from './AttendanceParseSummary';
import { DATE, keyOf, forServer, rollOf, monthsIn, monthSpan } from './attendanceRows';
import { takeHandoff } from './attendanceHandoff';
import { useBranch } from '../../../context/BranchContext';
import { unitOptions } from '../../../utils/hrLabels';
import { hasPermission } from '../../../utils/permissions';
import { errorText, toastUnlessHandled } from '../../../utils/apiError';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import PageHeader from '../../../components/PageHeader';

const { Text } = Typography;

/** A row that would be written: somebody typed a status into it, or a file supplied one. */
const isPending = (r) => r.status && (r._dirty || r._fromFile);

/**
 * Marking attendance and importing it, on one screen.
 *
 * <p>This was three screens doing one job: a form for one employee on one day, a grid for one day
 * of a whole unit, and a three-step upload whose review grid was already an editable table of
 * employee-days. Which one you needed depended on where the day had come from, which is not a
 * question anybody marking attendance should have to answer.</p>
 *
 * <p>One working set of employee-days, keyed by employee and date. A file fills it; the server
 * fills it for the scope being looked at; editing changes it. The scope controls decide what is
 * LISTED, never what is held - so switching from a date to an employee does not throw away the
 * month that was just uploaded, and saving writes everything held rather than what happens to be
 * on screen.</p>
 */
const AttendanceImport = () => {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const canAdd = hasPermission('hr-attendance', 'add');
  const canLock = hasPermission('hr-attendance', 'lock');

  // Units of the working branch only; "All branches" lists every unit
  const { activeBranchId } = useBranch();
  const [units, setUnits] = useState([]);
  const [unitId, setUnitId] = useState(undefined);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [roll, setRoll] = useState([]);

  // The scope: what the grid lists, which is not what the screen holds.
  const [scope, setScope] = useState('DATE');
  const [scopeDate, setScopeDate] = useState(dayjs());
  const [employeeId, setEmployeeId] = useState(undefined);
  const [scopeYear, setScopeYear] = useState(() => dayjs().year());
  const [scopeMonth, setScopeMonth] = useState(() => dayjs().month() + 1);

  // The working set, and the rule that decides what each day is. One place, shared with the
  // file: see useRowDerivation.
  const { rowsByKey, setRowsByKey, issuesByKey, setIssuesByKey, editRow } = useRowDerivation(unitId);
  const [parseStats, setParseStats] = useState(null);

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  // Why the grid is empty, when it is empty because the server refused rather than because the
  // day is unmarked. "Nothing for this scope yet" reads as an answer; it is not one.
  const [loadError, setLoadError] = useState(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState('SKIP');

  const [search, setSearch] = useState('');
  const [onlyAttention, setOnlyAttention] = useState(false);
  const [locks, setLocks] = useState([]);

  useEffect(() => {
    getActiveUnits(activeBranchId || undefined).then(setUnits).catch(() => {});
    // For the Leave Type cell: a day the machine called absent is often leave, and that
    // is the correction somebody makes most.
    getActiveLeaveTypes().then(setLeaveTypes).catch(() => setLeaveTypes([]));
  }, [activeBranchId]);

  useEffect(() => {
    if (!unitId) { setRoll([]); return; }
    rollOf(unitId).then(setRoll).catch(() => setRoll([]));
  }, [unitId]);

  /**
   * Picking another unit empties the working set.
   *
   * <p>It did not, and the rows stayed: J1 could be selected with B1's people still listed,
   * editable, and counted in "Save N Row(s)" - so another unit's month could be written from a
   * screen that said J1. The employee picker is cleared with them, since an employee of the old
   * unit is not in the new one's roll.</p>
   *
   * <p>This hangs off the picker rather than off a change of {@code unitId}, because the file
   * handoff below also sets the unit - with that month's rows, in the same commit. As an effect
   * watching {@code unitId} it emptied them again: StrictMode runs mount effects twice, and the
   * second run still saw the pre-handoff {@code unitId} while the ref it compared against had
   * already moved on, so the clear fired against a change nobody made. The rows and the FILE
   * scope went with it and the grid came up on today's date with nothing in it.</p>
   */
  const pickUnit = useCallback((next) => {
    const apply = () => {
      setUnitId(next);
      setRowsByKey(new Map());
      setIssuesByKey(new Map());
      setParseStats(null);
      setEmployeeId(undefined);
      setSearch('');
      setOnlyAttention(false);
      setScope('DATE');
    };
    // Asked, not done quietly: emptying the set throws away a month somebody may have spent
    // twenty minutes correcting. Cancelling leaves the picker on the unit it was showing,
    // because its value is the unit and nothing changed it.
    const unsaved = [...rowsByKey.values()].filter(isPending).length;
    if (!unsaved) { apply(); return; }
    modal.confirm({
      title: 'Discard what is on screen?',
      content: `${unsaved} row(s) here have not been saved. Changing the unit clears them, `
        + 'because an employee of one unit cannot be marked under another.',
      okText: 'Discard',
      okButtonProps: { danger: true },
      onOk: apply,
    });
  }, [rowsByKey, modal, setRowsByKey, setIssuesByKey]);

  /** The span the scope covers: one date, or one employee's period. */
  const span = useMemo(() => {
    // Rows just read have their own scope and need nothing from the server: they are already
    // held, and a file covers whichever employees and days it covers.
    if (scope === 'FILE') {
      return { from: undefined, to: undefined, employeeId: undefined };
    }
    if (scope === 'DATE') {
      return { from: scopeDate?.format(DATE), to: scopeDate?.format(DATE), employeeId: undefined };
    }
    const { from, to } = monthSpan(scopeYear, scopeMonth);
    return { from, to, employeeId };
  }, [scope, scopeDate, scopeYear, scopeMonth, employeeId]);

  const scopeReady = Boolean(unitId && span.from && span.to
    && (scope === 'DATE' || employeeId));

  /** Whether anything from a file is held, which is what makes the "Just read" scope worth offering. */
  const fileRowCount = useMemo(
    () => [...rowsByKey.values()].filter((r) => r._fromFile).length,
    [rowsByKey],
  );

  /**
   * The scope's rows from the server, laid UNDER what is already held.
   *
   * A row already in the working set has either been edited or come from a file, and
   * either way it is newer than the database. Browsing to another date and back must not
   * quietly undo a correction.
   */
  const loadScope = useCallback(async () => {
    if (!scopeReady) return;
    setLoading(true);
    try {
      const fetched = await getAttendanceRows({ unitId, ...span });
      setRowsByKey((prev) => {
        const next = new Map(prev);
        fetched.forEach((r) => { if (!next.has(keyOf(r))) next.set(keyOf(r), r); });
        return next;
      });
      setLoadError(null);
    } catch (e) {
      // axiosInstance already toasts the server's message; adding another here showed two. It is
      // kept for the grid's own empty text, which otherwise says the day is simply unmarked.
      setLoadError(e?.isEndpointMissing
        ? 'This screen needs a newer server build than the one running: attendance cannot be listed'
          + ' until the API is deployed. Reading a file in still works.'
        : errorText(e, 'The rows for this scope could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [scopeReady, unitId, span, setRowsByKey]);

  useEffect(() => { loadScope(); }, [loadScope]);

  /**
   * Rows a file read on the Reports screen left for review.
   *
   * Taken once, on arrival. The file itself was already kept there; nothing reaches attendance
   * until these are saved here.
   */
  useEffect(() => {
    const handed = takeHandoff();
    if (!handed?.parsed) return;
    const { parsed } = handed;
    // Land on the rows themselves. Without this the grid kept its own scope - today's date, no
    // unit - and the month that had just been read was filtered straight back out of sight.
    // Straight to setUnitId, never through pickUnit: that one empties the working set, which
    // is the opposite of what a handover is for.
    if (handed.unitId) setUnitId(handed.unitId);
    if (handed.year) setScopeYear(handed.year);
    if (handed.month) setScopeMonth(handed.month);
    setScope('FILE');
    setRowsByKey((prev) => {
      const next = new Map(prev);
      (parsed.rows ?? []).forEach((r) => next.set(keyOf(r), {
        ...r, source: 'IMPORT', _fromFile: true,
      }));
      return next;
    });
    const byKey = new Map();
    (parsed.issues ?? []).forEach((issue) => {
      const row = (parsed.rows ?? []).find(
        (r) => r.employeeNo === issue.employeeNo
          && String(issue.message).includes(r.attendanceDate),
      );
      if (!row) return;
      const k = keyOf(row);
      byKey.set(k, [...(byKey.get(k) ?? []), issue]);
    });
    setIssuesByKey(byKey);
    setParseStats({
      totalRows: parsed.totalRows, validRows: parsed.validRows,
      warningRows: parsed.warningRows, errorRows: parsed.errorRows,
      issues: parsed.issues ?? [],
    });
  }, [setRowsByKey, setIssuesByKey]);


  // Changing the unit or the file's period changes what reading it would mean, so the file
  // becomes readable again. Without this, "File Read" stuck: the rows had been checked
  // against the old window and there was no way to ask for them against the new one.

  /** The lock on every calendar month the scope touches - a period can cross one. */
  const months = useMemo(() => {
    // Rows just read have no span of their own, but they do have a month - and whether that
    // month is open is exactly what somebody about to save them needs to know.
    if (scope === 'FILE') {
      const { from, to } = monthSpan(scopeYear, scopeMonth);
      return monthsIn(from, to);
    }
    return monthsIn(span.from, span.to);
  }, [scope, scopeYear, scopeMonth, span.from, span.to]);

  const fetchLocks = useCallback(async () => {
    if (!unitId || !months.length) { setLocks([]); return; }
    const states = await Promise.all(months.map(async (m) => {
      try {
        const state = await getAttendanceLock(unitId, m.month, m.year);
        return { ...m, isLocked: Boolean(state?.isLocked) };
      } catch {
        // A missing lock state must not block the grid; treat it as open and let the
        // server refuse the write if it disagrees.
        return { ...m, isLocked: false };
      }
    }));
    setLocks(states);
  }, [unitId, months]);

  useEffect(() => { fetchLocks(); }, [fetchLocks]);

  const toggleLock = useCallback((entry) => {
    modal.confirm({
      title: entry.isLocked ? `Reopen ${entry.label}?` : `Lock ${entry.label}?`,
      content: entry.isLocked
        ? 'Attendance for this month becomes editable again. This is refused if payroll for the month has already been processed.'
        : 'Attendance for this month can no longer be changed by anyone, through this screen, the import, or a regularisation. Payroll expects the period to be locked before it runs.',
      okText: entry.isLocked ? 'Reopen' : 'Lock',
      okButtonProps: entry.isLocked ? { danger: true } : undefined,
      onOk: async () => {
        try {
          const fn = entry.isLocked ? unlockAttendanceMonth : lockAttendanceMonth;
          await fn({ unitId, month: entry.month, year: entry.year });
          message.success(entry.isLocked ? `${entry.label} reopened` : `${entry.label} locked`);
          fetchLocks();
        } catch (err) {
          toastUnlessHandled(message, err,
            `Could not ${entry.isLocked ? 'reopen' : 'lock'} the period`);
        }
      },
    });
  }, [unitId, modal, message, fetchLocks]);

  /** What will be written: a day with a status that somebody typed or a file supplied. */
  const pending = useMemo(() => [...rowsByKey.values()].filter(isPending), [rowsByKey]);

  // Leaving the screen with corrections still held asks first. They live in memory only:
  // nothing here has reached attendance until Save.
  useUnsavedChanges(pending.length > 0);

  const handleSave = useCallback(async () => {
    if (!pending.length) return;
    setSaving(true);
    try {
      const saved = await commitAttendanceImport(
        pending.map(forServer), duplicateStrategy === 'OVERWRITE',
      );
      message.success(`Saved ${saved.length} attendance record(s)`);
      setRowsByKey(new Map());
      setIssuesByKey(new Map());
      setParseStats(null);
      loadScope();
    } catch {
      // axiosInstance already toasts the server's message.
    } finally {
      setSaving(false);
    }
  }, [pending, duplicateStrategy, message, loadScope, setRowsByKey, setIssuesByKey]);

  /** The rows the scope lists, narrowed by the search and the attention toggle. */
  const visibleRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...rowsByKey.values()]
      .filter((r) => {
        if (scope === 'FILE') {
          if (!r._fromFile) return false;
        } else if (scope === 'DATE') {
          if (r.attendanceDate !== span.from) return false;
        } else {
          if (r.employeeId !== employeeId) return false;
          if (r.attendanceDate < span.from || r.attendanceDate > span.to) return false;
        }
        if (term && !`${r.employeeNo ?? ''} ${r.employeeName ?? ''}`.toLowerCase().includes(term)) {
          return false;
        }
        if (onlyAttention && !issuesByKey.has(keyOf(r))) return false;
        return true;
      })
      // One employee's month together, in date order, then the next employee's. Sorting by
      // date first interleaved them - KL2401 the 1st, KL2402 the 1st, KL2401 the 2nd - so
      // reading down one person's month meant skipping every other line. Within a date scope
      // every row shares the date anyway, so this only changes the two scopes that span days.
      .sort((a, b) => (a.employeeNo === b.employeeNo
        ? String(a.attendanceDate).localeCompare(String(b.attendanceDate))
        : String(a.employeeNo ?? '').localeCompare(String(b.employeeNo ?? ''), undefined, { numeric: true })));
  }, [rowsByKey, scope, span, employeeId, search, onlyAttention, issuesByKey]);

  const attentionCount = useMemo(
    () => [...rowsByKey.keys()].filter((k) => issuesByKey.has(k)).length,
    [rowsByKey, issuesByKey],
  );

  const rowColumns = useMemo(
    () => importReviewColumns({
      editable: canAdd && !saving,
      onEdit: editRow,
      leaveTypes,
      issuesByKey,
      scope,
    }),
    [canAdd, saving, editRow, leaveTypes, issuesByKey, scope],
  );

  const employeeOptions = useMemo(
    () => roll.map((e) => ({ value: e.id, label: `${e.employeeNo} - ${e.fullName}` })),
    [roll],
  );

  return (
    <>
      <PageHeader
        title="Attendance"
        extra={(
          <Space wrap>
            <Select
              placeholder="Select unit"
              style={{ width: 200 }}
              value={unitId}
              onChange={pickUnit}
              options={unitOptions(units)}
              showSearch
              optionFilterProp="label"
            />
            <Button
              icon={<FolderOpenOutlined />}
              onClick={() => navigate('/hr/attendance/reports', { state: { unitId } })}
            >
              Uploaded reports
            </Button>
          </Space>
        )}
      />

      <AttendanceParseSummary stats={parseStats} />

      <Card
        size="small"
        title={(
          <Space wrap>
            <span>
              {scope === 'FILE' ? 'Rows just read'
                : scope === 'DATE' ? 'Employees on this date' : "This employee's days"}
            </span>
            <Text type="secondary">({visibleRows.length})</Text>
          </Space>
        )}
        extra={canAdd && (
          <Space wrap>
            <Radio.Group
              size="small"
              value={duplicateStrategy}
              onChange={(e) => setDuplicateStrategy(e.target.value)}
              optionType="button"
              options={[
                { value: 'SKIP', label: 'Skip existing' },
                { value: 'OVERWRITE', label: 'Overwrite existing' },
              ]}
            />
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleSave}
              loading={saving}
              disabled={!pending.length}
            >
              Save {pending.length} Row(s)
            </Button>
          </Space>
        )}
      >
        <AttendanceScopeBar
          scope={scope}
          onScopeChange={setScope}
          scopeDate={scopeDate}
          onScopeDateChange={setScopeDate}
          employeeId={employeeId}
          onEmployeeChange={setEmployeeId}
          employeeOptions={employeeOptions}
          unitId={unitId}
          year={scopeYear}
          month={scopeMonth}
          onYearChange={setScopeYear}
          onMonthChange={setScopeMonth}
          search={search}
          onSearchChange={setSearch}
          onlyAttention={onlyAttention}
          onOnlyAttentionChange={setOnlyAttention}
          attentionCount={attentionCount}
          fileRowCount={fileRowCount}
          locks={locks}
          canLock={canLock}
          onToggleLock={toggleLock}
        />

        {/* Corrections happen here, not by editing the file and uploading it again.
            Nothing is written until Save, and the server checks every row on the way in. */}
        <Table
          rowKey={(r) => keyOf(r)}
          dataSource={visibleRows}
          columns={rowColumns}
          loading={loading}
          size="small"
          pagination={{ pageSize: 25, showSizeChanger: true }}
          scroll={{ x: 1400 }}
          locale={{
            emptyText: loadError
              || (unitId
                ? 'Nothing for this scope yet. Pick another date or employee, or read a file in.'
                : 'Choose a unit to begin.'),
          }}
        />
      </Card>
    </>
  );
};

export default AttendanceImport;
