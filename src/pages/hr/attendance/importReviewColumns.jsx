import { Select, InputNumber, Input, Tag, Tooltip } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import TimeInput from '../../../components/TimeInput';
import { ATTENDANCE_STATUS } from '../../../utils/hrConstants';
import { keyOf } from './attendanceRows';

const TIME = 'HH:mm';

const STATUS_OPTIONS = ATTENDANCE_STATUS.map((s) => ({ value: s.value, label: s.label }));
const SESSION_OPTIONS = [
  { value: 'FIRST_HALF', label: 'First half' },
  { value: 'SECOND_HALF', label: 'Second half' },
];

/** Statuses that are a day at work, so punches and overtime mean something on them. */
const WORKED = new Set(['PRESENT', 'HALF_DAY', 'ON_DUTY']);

/**
 * Hours between the punches, less the break - the same arithmetic the server does.
 *
 * Recomputed as somebody edits a time, so the figure they are correcting towards moves
 * with them. The server works it out again on commit from the employee's own shift, so
 * this is the hint; that is the record. The break is not known here, which is why a
 * row's hours can tighten by the break once it is saved.
 */
export const hoursBetween = (inTime, outTime) => {
  if (!inTime || !outTime) return null;
  const start = dayjs(inTime, TIME);
  const end = dayjs(outTime, TIME);
  if (!start.isValid() || !end.isValid()) return null;
  let minutes = end.diff(start, 'minute');
  if (minutes < 0) minutes += 24 * 60;
  return Math.round((minutes / 60) * 100) / 100;
};

/**
 * The rows about to be imported, as a grid somebody can correct in place.
 *
 * <p>The machine's report is the floor's record and it is not always right: a punch
 * missed on the way out, a day marked absent that was leave, a shift that reads as
 * nineteen hours. Those were readable before and not fixable - the only way through
 * was to edit the file and upload it again, which meant leaving the screen that had
 * just told you what was wrong.</p>
 *
 * <p>Everything a correction needs is editable here: the status, both punches, the
 * half-day session, the leave type and overtime. Nothing is saved until Import, and
 * the server validates the edited rows again on the way in - this grid is for getting
 * the month right, not for getting past the checks.</p>
 *
 * @param onEdit       (row, patch) - applies the change to that row
 * @param issuesByKey  the issues raised against a row, keyed by employee and date
 *
 * <p>Rows are addressed by themselves, never by their position. Ant Design hands `render` the
 * index within the PAGE being drawn, while the screen holds one list of every row in the scope,
 * so on page two the two disagreed: the amber flag was read off the wrong row and, worse, an
 * edit was applied to the wrong row - a punch corrected on page two changed another employee's
 * day, silently. There is nothing to keep in step once the row itself is the address.</p>
 * @param scope    'DATE' when every row is the same day, 'EMPLOYEE' when every row is the
 *                 same person. The column the scope makes redundant is left out rather than
 *                 repeated down the grid.
 */
export const importReviewColumns = ({ editable, onEdit, leaveTypes, issuesByKey, scope }) => {
  const cell = (record, field) => (value) => onEdit(record, { [field]: value });

  const time = (field) => (_, record) => {
    const value = record[field];
    if (!editable) return value || '—';
    // TimeInput, not antd's TimePicker: a punch is four digits somebody reads off a
    // register, and the picker made them scroll two columns and press OK for each one.
    // It takes and emits the same dayjs value, so nothing else here changes.
    return (
      <TimeInput
        value={value ? dayjs(value, TIME) : null}
        onChange={(picked) => cell(record, field)(picked ? picked.format(TIME) : null)}
        size="small"
        style={{ width: '100%' }}
      />
    );
  };

  const sameDay = scope === 'DATE';
  const samePerson = scope === 'EMPLOYEE';

  return [
    {
      // The flag goes on the row, not only in the list above: a month is three
      // hundred rows and scrolling for the one the list named is the slow part.
      title: '',
      key: 'flag',
      width: 40,
      fixed: 'left',
      render: (_, record) => {
        const issues = issuesByKey.get(keyOf(record));
        if (!issues?.length) return null;
        return (
          <Tooltip title={issues.map((i) => i.message).join(' · ')}>
            <WarningOutlined style={{ color: '#fa8c16' }} />
          </Tooltip>
        );
      },
    },
    ...(samePerson ? [] : [
      { title: 'Emp No', dataIndex: 'employeeNo', key: 'employeeNo', width: 100, fixed: 'left' },
      { title: 'Name', dataIndex: 'employeeName', key: 'employeeName', width: 170, fixed: 'left' },
    ]),
    ...(sameDay ? [] : [{
      title: 'Date',
      dataIndex: 'attendanceDate',
      key: 'attendanceDate',
      width: 120,
      fixed: samePerson ? 'left' : undefined,
      render: (v) => (v ? dayjs(v).format('DD-MMM-YYYY') : '-'),
    }]),
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      render: (value, record) => {
        if (!editable) {
          const s = ATTENDANCE_STATUS.find((o) => o.value === value);
          return s ? <Tag color={s.color}>{s.label}</Tag> : value;
        }
        return (
          <Select
            value={value}
            onChange={(next) => onEdit(record, {
              status: next,
              // A status that is not a half day cannot keep a session, and one that
              // is not leave cannot keep a leave type - the server refuses both.
              halfDaySession: next === 'HALF_DAY' ? record.halfDaySession : null,
              ...(next === 'LEAVE' || next === 'HALF_DAY'
                ? {} : { leaveTypeId: null, leaveTypeName: null }),
            })}
            options={STATUS_OPTIONS}
            size="small"
            style={{ width: '100%' }}
          />
        );
      },
    },
    {
      title: 'Session',
      dataIndex: 'halfDaySession',
      key: 'halfDaySession',
      width: 130,
      render: (value, record) => {
        if (!editable) return value || '—';
        return (
          <Select
            value={value}
            onChange={cell(record, 'halfDaySession')}
            options={SESSION_OPTIONS}
            disabled={record.status !== 'HALF_DAY'}
            allowClear
            size="small"
            style={{ width: '100%' }}
            placeholder="—"
          />
        );
      },
    },
    {
      title: 'Leave Type',
      dataIndex: 'leaveTypeId',
      key: 'leaveTypeId',
      width: 150,
      render: (value, record) => {
        if (!editable) return record.leaveTypeName || '—';
        return (
          <Select
            value={value}
            onChange={(id) => onEdit(record, {
              leaveTypeId: id ?? null,
              leaveTypeName: leaveTypes.find((t) => t.id === id)?.name ?? null,
            })}
            options={leaveTypes.map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` }))}
            disabled={record.status !== 'LEAVE' && record.status !== 'HALF_DAY'}
            allowClear
            showSearch
            optionFilterProp="label"
            size="small"
            style={{ width: '100%' }}
            placeholder="—"
          />
        );
      },
    },
    {
      // What the unworked half costs. A half day is either covered by approved leave or it is
      // loss of pay, and which one decides a day's wages - it should not have to be inferred
      // from whether the Leave Type cell beside it happens to be empty.
      title: 'Cover',
      key: 'cover',
      width: 110,
      render: (_, record) => {
        if (record.status !== 'HALF_DAY') return '—';
        if (record.leaveTypeId) {
          const type = leaveTypes.find((lt) => lt.id === record.leaveTypeId);
          return <Tag color="blue">{type?.code ?? record.leaveTypeName ?? 'Leave'}</Tag>;
        }
        return <Tag color="orange">LOP 0.5</Tag>;
      },
    },
    { title: 'In', dataIndex: 'inTime', key: 'inTime', width: 110, render: time('inTime') },
    { title: 'Out', dataIndex: 'outTime', key: 'outTime', width: 110, render: time('outTime') },
    {
      title: 'Hours',
      dataIndex: 'totalHours',
      key: 'totalHours',
      width: 80,
      align: 'right',
      // Never editable: it is the gap between the two punches, and a third number
      // that can disagree with them is one more thing to reconcile.
      render: (v) => (v == null ? '—' : Number(v)),
    },
    {
      title: 'OT',
      dataIndex: 'otHours',
      key: 'otHours',
      width: 90,
      align: 'right',
      render: (value, record) => {
        if (!editable) return value ?? 0;
        return (
          <InputNumber
            value={value ?? 0}
            onChange={(next) => cell(record, 'otHours')(next ?? 0)}
            min={0}
            max={12}
            step={0.5}
            disabled={!WORKED.has(record.status)}
            size="small"
            style={{ width: '100%' }}
          />
        );
      },
    },
    {
      // Carried over from the by-date grid, which had it and the review grid did not.
      // A corrected day usually wants a word saying why.
      title: 'Remarks',
      dataIndex: 'remarks',
      key: 'remarks',
      width: 180,
      render: (value, record) => {
        if (!editable) return value || '—';
        return (
          <Input
            value={value ?? ''}
            onChange={(e) => cell(record, 'remarks')(e.target.value || null)}
            size="small"
            placeholder="Remarks"
          />
        );
      },
    },
  ];
};
