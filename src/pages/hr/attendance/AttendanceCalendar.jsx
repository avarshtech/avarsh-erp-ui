import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  App, Calendar, Select, Row, Col, Tag, Drawer, Descriptions, Space, Spin,
  Card, Statistic, DatePicker, Segmented, Empty, Typography, Divider,
} from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getAttendanceCalendar, getAttendanceSummary } from '../../../services/hr/attendanceService';
import { getActiveUnits } from '../../../services/master/unitService';
import { useBranch } from '../../../context/BranchContext';
import { getActiveDepartmentsByUnit } from '../../../services/master/hrMasterService';
import { ATTENDANCE_STATUS } from '../../../utils/hrConstants';
import { unitOptions } from '../../../utils/hrLabels';
import useEmployeePicker from '../useEmployeePicker';
import PageHeader from '../../../components/PageHeader';
import { toastUnlessHandled } from '../../../utils/apiError';
import { DATE_INPUT_FORMATS } from '../../../utils/uiConstants';

const { Text } = Typography;

const statusMap = Object.fromEntries(ATTENDANCE_STATUS.map((s) => [s.value, s]));

/** The API sends LocalTime as HH:mm:ss; the seconds are never meaningful here. */
const clockTime = (value) => (value ? String(value).slice(0, 5) : '-');

/**
 * Hours between the punches, when both are there and run forwards.
 *
 * Deliberately silent on a pair that crosses midnight rather than guessing:
 * this panel does not know the employee's shift, and payroll's own figure
 * subtracts the break. A number here that disagreed with the payslip would be
 * worse than no number.
 */
const workedHours = (day) => {
  if (!day.inTime || !day.outTime) return null;
  const [inH, inM] = String(day.inTime).split(':').map(Number);
  const [outH, outM] = String(day.outTime).split(':').map(Number);
  const minutes = (outH * 60 + outM) - (inH * 60 + inM);
  if (minutes <= 0) return null;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
};

/**
 * Short labels for the coloured cell. The full label is too long to read at
 * calendar-cell width, so each status gets an abbreviation that still reads as
 * a word rather than a code.
 */
const CELL_LABEL = {
  PRESENT: 'Present',
  ABSENT: 'Absent',
  HALF_DAY: 'Half Day',
  WEEKLY_OFF: 'Week Off',
  NATIONAL_HOLIDAY: 'Holiday',
  LEAVE: 'Leave',
  ON_DUTY: 'On Duty',
};

/**
 * Text colour for a filled cell. The weekly-off grey is light enough that white
 * text on it fails contrast, so it keeps dark text.
 */
const LIGHT_BACKGROUNDS = new Set(['WEEKLY_OFF']);

const textColourFor = (status) => (LIGHT_BACKGROUNDS.has(status) ? 'rgba(0,0,0,0.75)' : '#fff');

const AttendanceCalendar = () => {
  const { message } = App.useApp();
  // Units of the working branch only; "All branches" lists every unit
  const { activeBranchId } = useBranch();
  const [loading, setLoading] = useState(false);
  const [units, setUnits] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [unitId, setUnitId] = useState(undefined);
  const [departmentId, setDepartmentId] = useState(undefined);
  const [employeeId, setEmployeeId] = useState(undefined);
  const employees = useEmployeePicker({ unitId, departmentId, needsUnit: true });
  const [currentMonth, setCurrentMonth] = useState(dayjs());
  const [calendarData, setCalendarData] = useState({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState(null);

  // Summary can follow the calendar month or a range the user picks.
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [rangeMode, setRangeMode] = useState('MONTH');
  const [customRange, setCustomRange] = useState([dayjs().startOf('month'), dayjs()]);

  // Employment dates drive whether a blank day is a gap or simply out of scope.
  const selectedEmployee = employees.picked?.id === employeeId ? employees.picked : null;
  const joiningDate = useMemo(
    () => (selectedEmployee?.dateOfJoining ? dayjs(selectedEmployee.dateOfJoining) : null),
    [selectedEmployee],
  );
  const leavingDate = useMemo(
    () => (selectedEmployee?.dateOfLeaving ? dayjs(selectedEmployee.dateOfLeaving) : null),
    [selectedEmployee],
  );

  useEffect(() => {
    getActiveUnits(activeBranchId || undefined).then(setUnits).catch(() => {});
  }, [activeBranchId]);

  useEffect(() => {
    if (unitId) {
      getActiveDepartmentsByUnit(unitId).then(setDepartments).catch(() => {});
    } else {
      setDepartments([]);
    }
    setDepartmentId(undefined);
    setEmployeeId(undefined);
  }, [unitId]);

  useEffect(() => {
    setEmployeeId(undefined);
  }, [unitId, departmentId]);

  // Picking another employee or month while a request is out sends a new one; the answer to the old one
  // can arrive last, and must not land under the new selection (U364). Each request takes a number, and
  // only the latest one's answer is kept.
  const calendarSeq = useRef(0);
  const summarySeq = useRef(0);

  const fetchCalendar = useCallback(async () => {
    const mine = ++calendarSeq.current;
    if (!employeeId) {
      setCalendarData({});
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getAttendanceCalendar(employeeId, currentMonth.year(), currentMonth.month() + 1);
      if (mine !== calendarSeq.current) return;
      // The API returns an AttendanceCalendarDTO object, not a bare array - the
      // days live under `days`. Treating the response itself as an array threw
      // a TypeError that the empty catch below reported as a load failure.
      const map = {};
      (data?.days || []).forEach((item) => {
        map[item.date] = item;
      });
      setCalendarData(map);
    } catch {
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      if (mine === calendarSeq.current) setLoading(false);
    }
  }, [employeeId, currentMonth]);

  useEffect(() => {
    fetchCalendar();
  }, [fetchCalendar]);

  const summaryRange = useMemo(() => {
    if (rangeMode === 'CUSTOM' && customRange?.[0] && customRange?.[1]) {
      return [customRange[0], customRange[1]];
    }
    return [currentMonth.startOf('month'), currentMonth.endOf('month')];
  }, [rangeMode, customRange, currentMonth]);

  const fetchSummary = useCallback(async () => {
    const mine = ++summarySeq.current;
    if (!employeeId) {
      setSummary(null);
      setSummaryLoading(false);
      return;
    }
    setSummaryLoading(true);
    try {
      const data = await getAttendanceSummary(
        employeeId,
        summaryRange[0].format('YYYY-MM-DD'),
        summaryRange[1].format('YYYY-MM-DD'),
      );
      if (mine === summarySeq.current) setSummary(data);
    } catch (err) {
      if (mine !== summarySeq.current) return;
      toastUnlessHandled(message, err, 'Failed to load attendance summary');
      setSummary(null);
    } finally {
      if (mine === summarySeq.current) setSummaryLoading(false);
    }
  }, [employeeId, summaryRange, message]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handlePanelChange = useCallback((value) => {
    setCurrentMonth(value);
  }, []);

  const handleDayClick = useCallback((date) => {
    const key = date.format('YYYY-MM-DD');
    const record = calendarData[key];
    if (record) {
      // The record carries its own `date` as a string from the API, so spreading
      // it last overwrote the dayjs and the drawer died on date.format(). The
      // dayjs wins because that is what this screen does arithmetic with.
      setSelectedDay({ ...record, date });
      setDrawerOpen(true);
    }
  }, [calendarData]);

  /**
   * Fills the whole cell with the status colour and writes the status in it.
   * A coloured dot alone forced a lookup against the legend for every day.
   */
  const cellRender = useCallback((current) => {
    const key = current.format('YYYY-MM-DD');
    const record = calendarData[key];

    // No record. Distinguish a genuine gap from a day outside employment or
    // still in the future, so a mid-month joiner is not shown as missing data.
    if (!record) {
      const outsideEmployment =
        (joiningDate && current.isBefore(joiningDate, 'day')) ||
        (leavingDate && current.isAfter(leavingDate, 'day'));
      if (outsideEmployment || current.isAfter(dayjs(), 'day')) return null;

      return (
        <div style={{
          border: '1px dashed rgba(0,0,0,0.15)', borderRadius: 4, textAlign: 'center',
          padding: '4px 2px', fontSize: 11, color: 'rgba(0,0,0,0.35)',
        }}>
          Not marked
        </div>
      );
    }

    const status = statusMap[record.status];
    if (!status) return null;

    // halfDaySession names the half that was WORKED, not the half taken off
    // (AttendanceDaily: "FIRST_HALF = left after the first half"). The cell used to read
    // "1st half" beside a "Half Taken" label on the panel below, which said the opposite
    // of what the value means.
    const session = record.halfDaySession === 'SECOND_HALF' ? 'worked 2nd'
      : record.halfDaySession === 'FIRST_HALF' ? 'worked 1st' : null;

    return (
      <div
        onClick={() => handleDayClick(current)}
        style={{
          cursor: 'pointer', textAlign: 'center', borderRadius: 4,
          background: status.color, color: textColourFor(record.status),
          padding: '4px 2px', lineHeight: 1.3, minHeight: 34,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600 }}>
          {CELL_LABEL[record.status] || status.label}
        </div>
        {session && <div style={{ fontSize: 10, opacity: 0.9 }}>{session} half</div>}
        {record.leaveTypeName && (
          <div style={{ fontSize: 10, opacity: 0.9 }}>{record.leaveTypeName}</div>
        )}
        {Number(record.otHours) > 0 && (
          <div style={{ fontSize: 10, opacity: 0.9 }}>OT {record.otHours}h</div>
        )}
      </div>
    );
  }, [calendarData, handleDayClick, joiningDate, leavingDate]);

  const legend = useMemo(() => (
    <Space wrap size={[8, 8]} style={{ marginBottom: 16 }}>
      {ATTENDANCE_STATUS.map((s) => (
        <span
          key={s.value}
          style={{
            background: s.color, color: textColourFor(s.value),
            borderRadius: 4, padding: '2px 10px', fontSize: 12, fontWeight: 500,
          }}
        >
          {CELL_LABEL[s.value] || s.label}
        </span>
      ))}
      <span style={{
        border: '1px dashed rgba(0,0,0,0.2)', borderRadius: 4,
        padding: '2px 10px', fontSize: 12, color: 'rgba(0,0,0,0.45)',
      }}>
        Not marked
      </span>
    </Space>
  ), []);

  return (
    <>
      <PageHeader title="Attendance Calendar" />
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8} md={6}>
          <Select
            placeholder="Select Unit"
            allowClear
            style={{ width: '100%' }}
            value={unitId}
            onChange={setUnitId}
            options={unitOptions(units)}
          />
        </Col>
        <Col xs={24} sm={8} md={6}>
          <Select
            placeholder="Select Department"
            allowClear
            style={{ width: '100%' }}
            value={departmentId}
            onChange={setDepartmentId}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
            disabled={!unitId}
          />
        </Col>
        <Col xs={24} sm={8} md={6}>
          <Select
            placeholder="Select Employee"
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: '100%' }}
            value={employeeId}
            onChange={(id) => { setEmployeeId(id); employees.pick(id); }}
            {...employees.selectProps}
            disabled={!unitId}
          />
        </Col>
      </Row>
      {legend}
      <Spin spinning={loading}>
        <Calendar
          value={currentMonth}
          onPanelChange={handlePanelChange}
          cellRender={cellRender}
          headerRender={({ value, onChange }) => (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '8px 0' }}>
              <LeftOutlined style={{ cursor: 'pointer' }} onClick={() => onChange(value.subtract(1, 'month'))} />
              <span style={{ fontWeight: 600, fontSize: 16 }}>{value.format('MMMM YYYY')}</span>
              <RightOutlined style={{ cursor: 'pointer' }} onClick={() => onChange(value.add(1, 'month'))} />
            </div>
          )}
        />
      </Spin>

      {employeeId && (
        <Card
          size="small"
          style={{ marginTop: 16 }}
          title={
            <Space wrap>
              <span>Summary</span>
              <Segmented
                size="small"
                value={rangeMode}
                onChange={setRangeMode}
                options={[
                  { value: 'MONTH', label: currentMonth.format('MMM YYYY') },
                  { value: 'CUSTOM', label: 'Custom range' },
                ]}
              />
              {rangeMode === 'CUSTOM' && (
                <DatePicker.RangePicker
                  size="small"
                  value={customRange}
                  onChange={setCustomRange}
                  format={DATE_INPUT_FORMATS}
                  allowClear={false}
                />
              )}
            </Space>
          }
        >
          <Spin spinning={summaryLoading}>
            {!summary ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No summary" />
            ) : (
              <>
                <Row gutter={[16, 16]}>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="Present" value={summary.present} styles={{ content: { color: '#52c41a' } }} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="Absent" value={summary.absent} styles={{ content: { color: '#ff4d4f' } }} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic
                      title="Half Day"
                      value={summary.halfDay}
                      styles={{ content: { color: '#faad14' } }}
                      suffix={
                        summary.halfDay > 0
                          ? <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
                              ({summary.halfDayFirst} 1st / {summary.halfDaySecond} 2nd)
                            </span>
                          : null
                      }
                    />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="Leave" value={summary.leave} styles={{ content: { color: '#1677ff' } }} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="On Duty" value={summary.onDuty} styles={{ content: { color: '#13c2c2' } }} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="Week Off" value={summary.weeklyOff} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="Holiday" value={summary.holiday} styles={{ content: { color: '#722ed1' } }} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="OT Hours" value={summary.totalOtHours ?? 0} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    {/* Days OF THE MONTH that are paid - the weekly offs and holidays
                        among them - so in a 31-day month this runs well past 26. The
                        wage figures below are the ones payroll uses. */}
                    <Statistic
                      title="Payable Days (calendar)"
                      value={summary.payableDays ?? 0}
                      styles={{ content: { fontWeight: 600 } }}
                    />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic title="LOP Days" value={summary.lopDays ?? 0} styles={{ content: { color: '#ff4d4f' } }} />
                  </Col>
                  <Col xs={12} sm={8} md={4}>
                    <Statistic
                      title="Not Marked"
                      value={summary.notMarked}
                      styles={{ content: { color: summary.notMarked > 0 ? '#fa8c16' : undefined } }}
                    />
                  </Col>
                </Row>

                {/* What payroll will actually pay, from payroll's own calculation.
                    The counts above are days of the month; these are days of wage out
                    of the basis the month's salary is divided by - a different number
                    in a different unit. Both on one screen, because the month that
                    showed 1.5 days lost here and a full month's pay on the payslip was
                    only findable by holding the two side by side. Absent for a custom
                    range: part of a month has no wage days. */}
                {summary.wageDays != null && (
                  <>
                    <Divider style={{ margin: '12px 0' }} />
                    <Row gutter={[16, 12]} align="middle">
                      <Col xs={24} md={10}>
                        <Text type="secondary">
                          As payroll pays it, out of {summary.wageDaysBasis} wage days a month
                        </Text>
                      </Col>
                      <Col xs={12} sm={8} md={4}>
                        <Statistic
                          title="Paid Days"
                          value={summary.wageDays}
                          suffix={<Text type="secondary" style={{ fontSize: 13 }}>/ {summary.wageDaysBasis}</Text>}
                          styles={{ content: { fontWeight: 600 } }}
                        />
                      </Col>
                      <Col xs={12} sm={8} md={4}>
                        <Statistic
                          title="Unpaid Days"
                          value={summary.wageLopDays}
                          styles={{ content: { color: '#ff4d4f' } }}
                        />
                      </Col>
                    </Row>
                  </>
                )}

                {summary.leaveBreakdown?.length > 0 && (
                  <>
                    <Divider style={{ margin: '12px 0' }} />
                    <Space wrap size={[8, 8]}>
                      <Text type="secondary">Leave taken:</Text>
                      {summary.leaveBreakdown.map((l) => (
                        <Tag key={l.leaveTypeName} color="blue">
                          {l.leaveTypeName}: {l.days}
                        </Tag>
                      ))}
                    </Space>
                  </>
                )}

                {/* Context that stops the counts being misread. */}
                {(summary.outsideEmployment > 0 || summary.future > 0 || summary.notMarked > 0) && (
                  <>
                    <Divider style={{ margin: '12px 0' }} />
                    <Space wrap size={[8, 8]}>
                      {summary.notMarked > 0 && (
                        <Tag color="orange">
                          {summary.notMarked} day(s) not marked — these are gaps in the record
                        </Tag>
                      )}
                      {summary.outsideEmployment > 0 && (
                        <Tag>
                          {summary.outsideEmployment} day(s) outside employment
                          {summary.dateOfJoining && ` (joined ${dayjs(summary.dateOfJoining).format('DD-MMM-YYYY')})`}
                          {summary.dateOfLeaving && ` (left ${dayjs(summary.dateOfLeaving).format('DD-MMM-YYYY')})`}
                        </Tag>
                      )}
                      {summary.future > 0 && <Tag>{summary.future} day(s) still to come</Tag>}
                    </Space>
                  </>
                )}
              </>
            )}
          </Spin>
        </Card>
      )}

      <Drawer
        title={selectedDay ? selectedDay.date.format('dddd, DD MMM YYYY') : 'Attendance'}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        size={420}
      >
        {selectedDay && (
          <>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{selectedEmployee?.fullName}</div>
              {selectedEmployee?.employeeNo && (
                <div style={{ fontSize: 12, opacity: 0.65 }}>{selectedEmployee.employeeNo}</div>
              )}
            </div>
            <Descriptions
              column={1}
              bordered
              size="small"
              items={[
                {
                  key: 'status',
                  label: 'Status',
                  children: (
                    <Tag color={statusMap[selectedDay.status]?.tag}>
                      {statusMap[selectedDay.status]?.label ?? selectedDay.status}
                    </Tag>
                  ),
                },
                { key: 'inTime', label: 'In Time', children: clockTime(selectedDay.inTime) },
                { key: 'outTime', label: 'Out Time', children: clockTime(selectedDay.outTime) },
                // Only worth a row when there is one: an hours row reading "-" on
                // every ordinary day is noise on a panel this small.
                workedHours(selectedDay) && {
                  key: 'hoursWorked', label: 'Hours Worked', children: workedHours(selectedDay),
                },
                Number(selectedDay.otHours) > 0 && {
                  key: 'overtime', label: 'Overtime', children: `${Number(selectedDay.otHours)} h`,
                },
                selectedDay.halfDaySession && {
                  key: 'halfWorked',
                  label: 'Half Worked',
                  children: selectedDay.halfDaySession === 'FIRST_HALF'
                    ? 'First half (left early)' : 'Second half (arrived late)',
                },
                selectedDay.leaveTypeName && {
                  key: 'leaveType', label: 'Leave Type', children: selectedDay.leaveTypeName,
                },
              ].filter(Boolean)}
            />
          </>
        )}
      </Drawer>
    </>
  );
};

export default AttendanceCalendar;
