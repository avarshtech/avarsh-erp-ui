import { Select, Button, Space, Radio, Tag, Typography, Input, Checkbox } from 'antd';
import { LockOutlined, UnlockOutlined, SearchOutlined } from '@ant-design/icons';
import DateInput from '../../../components/DateInput';
import { MONTHS, YEARS } from './attendanceRows';

const { Text } = Typography;

/**
 * What the list is showing, and whether its months are open.
 *
 * <p>Two controls: the first picks whether the list is a date or an employee, the second is
 * whatever the first one asks for. They sit directly above the grid rather than up with the
 * upload, because they are read and changed constantly while a file is chosen once.</p>
 *
 * <p>The locks belong here for the same reason - a lock is on the month being looked at, and
 * which month that is comes from these controls.</p>
 */
const AttendanceScopeBar = ({
  scope, onScopeChange,
  scopeDate, onScopeDateChange,
  employeeId, onEmployeeChange, employeeOptions, unitId,
  year, month, onYearChange, onMonthChange,
  search, onSearchChange, onlyAttention, onOnlyAttentionChange, attentionCount, fileRowCount,
  locks, canLock, onToggleLock,
}) => (
  <Space wrap align="end" style={{ marginBottom: 12, rowGap: 8 }}>
    <div>
      <div style={{ marginBottom: 4 }}><Text type="secondary">List by</Text></div>
      <Radio.Group
        value={scope}
        onChange={(e) => onScopeChange(e.target.value)}
        optionType="button"
        buttonStyle="solid"
        options={[
          // Only once a file has been read. It is how somebody reviews what they just brought
          // in, whatever employees and days it turned out to cover.
          ...(fileRowCount > 0
            ? [{ value: 'FILE', label: `Just read (${fileRowCount})` }] : []),
          { value: 'DATE', label: 'Date' },
          { value: 'EMPLOYEE', label: 'Employee' },
        ]}
      />
    </div>

    {scope === 'FILE' ? null : scope === 'DATE' ? (
      <div>
        <div style={{ marginBottom: 4 }}><Text type="secondary">Date</Text></div>
        {/* Typed, with the separators filling themselves in, and the calendar still a click
            away for the days worth picking rather than typing. */}
        <DateInput
          style={{ width: 180 }}
          value={scopeDate}
          onChange={onScopeDateChange}
          allowClear={false}
        />
      </div>
    ) : (
      <>
        <div>
          <div style={{ marginBottom: 4 }}><Text type="secondary">Employee</Text></div>
          <Select
            placeholder={unitId ? 'Select employee' : 'Pick a unit first'}
            style={{ width: 240 }}
            value={employeeId}
            onChange={onEmployeeChange}
            options={employeeOptions}
            disabled={!unitId}
            showSearch
            optionFilterProp="label"
          />
        </div>
        {/* A month, as the upload bar asks for one. An employee's attendance is read a month at
            a time, and two dates were two chances to disagree about which month that is. */}
        <div>
          <div style={{ marginBottom: 4 }}><Text type="secondary">Month</Text></div>
          <Select style={{ width: 150 }} value={month} onChange={onMonthChange} options={MONTHS} />
        </div>
        <div>
          <div style={{ marginBottom: 4 }}><Text type="secondary">Year</Text></div>
          <Select style={{ width: 110 }} value={year} onChange={onYearChange} options={YEARS} />
        </div>
      </>
    )}

    {/* The filters live with the scope, not up in the header beside Save: they decide what is
        listed, which is the same question the controls to their left answer. */}
    {scope !== 'EMPLOYEE' && (
      <div>
        <div style={{ marginBottom: 4 }}><Text type="secondary">Find</Text></div>
        <Input
          prefix={<SearchOutlined />}
          placeholder="Employee"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          allowClear
          style={{ width: 190 }}
        />
      </div>
    )}

    {/* Only when there is something to narrow to. A permanently greyed checkbox reads as a
        broken control rather than as "nothing needs attention". */}
    {attentionCount > 0 && (
      <Checkbox
        checked={onlyAttention}
        onChange={(e) => onOnlyAttentionChange(e.target.checked)}
        style={{ marginBottom: 4 }}
      >
        Only rows needing attention ({attentionCount})
      </Checkbox>
    )}

    {canLock && locks.map((entry) => (
      <Space key={`${entry.year}-${entry.month}`} size={4}>
        <Tag color={entry.isLocked ? 'red' : 'green'}>
          {entry.label} {entry.isLocked ? 'locked' : 'open'}
        </Tag>
        <Button
          size="small"
          icon={entry.isLocked ? <UnlockOutlined /> : <LockOutlined />}
          onClick={() => onToggleLock(entry)}
        >
          {entry.isLocked ? 'Reopen' : 'Lock'}
        </Button>
      </Space>
    ))}
  </Space>
);

export default AttendanceScopeBar;
