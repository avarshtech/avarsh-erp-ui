import { Card, Row, Col, Statistic, Table, Tag } from 'antd';

const ISSUE_COLUMNS = [
  { title: 'Emp No', dataIndex: 'employeeNo', key: 'employeeNo', width: 110 },
  { title: 'Column', dataIndex: 'field', key: 'field', width: 150 },
  {
    title: 'Severity',
    dataIndex: 'severity',
    key: 'severity',
    width: 100,
    render: (v) => <Tag color={v === 'ERROR' ? 'error' : 'warning'}>{v}</Tag>,
  },
  { title: 'Problem', dataIndex: 'message', key: 'message' },
];

/**
 * What the last read made of the file: the counts, and every row that needs looking at.
 *
 * <p>Its own component so the screen stays under the line limit, and because it only means
 * anything right after a file has been read - a grid being marked by hand has nothing to say
 * here.</p>
 */
const AttendanceParseSummary = ({ stats }) => {
  if (!stats) return null;

  return (
    <>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Row gutter={16}>
          <Col xs={12} sm={6}><Statistic title="Rows in file" value={stats.totalRows} /></Col>
          <Col xs={12} sm={6}>
            <Statistic title="Readable" value={stats.validRows} styles={{ content: { color: '#52c41a' } }} />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic title="Warnings" value={stats.warningRows} styles={{ content: { color: '#faad14' } }} />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic title="Errors" value={stats.errorRows} styles={{ content: { color: '#ff4d4f' } }} />
          </Col>
        </Row>
      </Card>

      {stats.issues?.length > 0 && (
        <Card size="small" title={`Issues (${stats.issues.length})`} style={{ marginBottom: 16 }}>
          <Table
            rowKey={(r, i) => `${r.employeeNo}-${r.field}-${i}`}
            dataSource={stats.issues}
            columns={ISSUE_COLUMNS}
            size="small"
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 700 }}
          />
        </Card>
      )}
    </>
  );
};

export default AttendanceParseSummary;
