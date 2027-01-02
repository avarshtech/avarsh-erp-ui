import { Card, Row, Col, Select, Button, Upload, Space, Alert, Typography } from 'antd';
import {
  UploadOutlined, DownloadOutlined, PaperClipOutlined, CloseOutlined,
} from '@ant-design/icons';
import { unitOptions } from '../../../utils/hrLabels';
import { MONTHS, YEARS } from './attendanceRows';

const { Text } = Typography;

/**
 * The unit, and the file.
 *
 * <p>Nothing else. This bar used to carry the scope controls and the month locks too, which put
 * the question "what am I looking at" in the same box as "where is this month coming from" - two
 * different jobs, and the file one is done once while the other is used all day. The scope now
 * sits with the list it scopes, where somebody changing it can see what changed.</p>
 */
const AttendanceUploadBar = ({
  units, unitId, onUnitChange, year, month, onYearChange, onMonthChange,
  file, alreadyRead, onFilePick, onFileClear, onDownloadTemplate, onReadFile, parsing,
}) => (
  <Card size="small" style={{ marginBottom: 16 }}>
    <Row gutter={[16, 16]} align="bottom">
      <Col xs={24} sm={10} md={6}>
        <div style={{ marginBottom: 4 }}><Text type="secondary">Unit</Text></div>
        <Select
          placeholder="Select unit"
          style={{ width: '100%' }}
          value={unitId}
          onChange={onUnitChange}
          options={unitOptions(units)}
          showSearch
          optionFilterProp="label"
        />
      </Col>

      {/* The month the file is FILED under, and the period its rows are checked against. One
          control, because a monthly export covers a month - typing a period separately was a
          second answer that could disagree with the first. */}
      <Col xs={12} sm={7} md={4}>
        <div style={{ marginBottom: 4 }}><Text type="secondary">Month</Text></div>
        <Select
          style={{ width: '100%' }}
          value={month}
          onChange={onMonthChange}
          options={MONTHS}
        />
      </Col>
      <Col xs={12} sm={7} md={3}>
        <div style={{ marginBottom: 4 }}><Text type="secondary">Year</Text></div>
        <Select
          style={{ width: '100%' }}
          value={year}
          onChange={onYearChange}
          options={YEARS}
        />
      </Col>

      <Col xs={24} md={10}>
        <Space wrap align="center">
          <Button icon={<DownloadOutlined />} onClick={onDownloadTemplate} disabled={!unitId}>
            Download Template
          </Button>
          <Upload
            accept=".xlsx,.xls,.csv"
            maxCount={1}
            showUploadList={false}
            beforeUpload={(f) => { onFilePick(f); return false; }}
            fileList={file ? [file] : []}
          >
            <Button icon={<UploadOutlined />} disabled={!unitId}>
              {file ? 'Change File' : 'Select File'}
            </Button>
          </Upload>
          {/* Read once. The rows are held from then on and edited in the grid, so reading the
              same file again would re-apply what is already there. Choosing another file makes
              the button live again, because that is a different file to read. */}
          <Button
            type="primary"
            onClick={onReadFile}
            loading={parsing}
            disabled={!file || !unitId || alreadyRead}
          >
            {alreadyRead ? 'File Read' : 'Read File'}
          </Button>
        </Space>
      </Col>
    </Row>

    {/* The chosen file on a line of its own. Inside the button Space it wrapped within that
        column, made it two rows tall, and align="bottom" then pushed the unit and the dates
        down to meet it - the row came apart the moment a file was picked. */}
    {file && (
      <div className="attendance-import-file" style={{ maxWidth: 420 }}>
        <PaperClipOutlined className="attendance-import-file-icon" />
        <span className="attendance-import-file-name" title={file.name}>{file.name}</span>
        <Text type="secondary" className="attendance-import-file-size">
          {(file.size / 1024).toFixed(0)} KB
        </Text>
        <Button
          type="text"
          size="small"
          aria-label="Remove the selected file"
          icon={<CloseOutlined />}
          onClick={onFileClear}
        />
      </div>
    )}

    {!unitId && (
      <Alert
        type="info"
        showIcon
        style={{ marginTop: 12 }}
        title="Choose a unit first. The list and the template are both for that unit's employees."
      />
    )}

    <Alert
      type="info"
      showIcon
      style={{ marginTop: 12 }}
      title="The punches decide the day"
      description={(
        <div>
          <div>
            Fill in or upload In Time and Out Time. The status, which half of a half day was worked,
            the leave that covers it and the overtime it earns are all worked out from the punches
            against the employee&apos;s shift.
          </div>
          <div style={{ marginTop: 6 }}>
            A day with no punches is read as a holiday, a weekly off, approved leave or an absence,
            in that order. Overtime starts only once they stay past the shift&apos;s end by more
            than its grace, and is then counted from the end time. Which days are weekly offs is set
            under HR Masters, Statutory Figures.
          </div>
          <div style={{ marginTop: 6 }}>
            The month above is the one the file is <strong>filed under</strong>, and the period its
            rows are checked against - not what the list below shows. A row dated outside that month
            is refused, which is how a September export is caught before it is kept as November. One
            file per unit per month: reading another replaces it, and the screen asks first.
          </div>
        </div>
      )}
    />
  </Card>
);

export default AttendanceUploadBar;
