import { Card, Table, Button, Tag, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

const { Text } = Typography;

/**
 * The months this unit already has a file for.
 *
 * <p>A month's export used to be read once and then gone, so a payslip queried half a year later
 * had no document behind it. Every file that has been read is listed here with what the read made
 * of it, and the original is a click away.</p>
 */
const AttendanceReportList = ({ reports, loading }) => {
  const columns = [
    {
      title: 'Month',
      key: 'month',
      width: 150,
      render: (_, r) => <Text strong>{r.monthName} {r.year}</Text>,
    },
    {
      title: 'File',
      dataIndex: 'originalFilename',
      key: 'originalFilename',
      ellipsis: true,
      render: (name, r) => (
        <>
          <div>{name}</div>
          {r.fileSizeBytes != null && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {(r.fileSizeBytes / 1024).toFixed(0)} KB
            </Text>
          )}
        </>
      ),
    },
    {
      title: 'Rows',
      key: 'rows',
      width: 190,
      render: (_, r) => (
        <>
          <span>{r.totalRows ?? '—'}</span>
          {r.warningRows > 0 && <Tag color="orange" style={{ marginLeft: 6 }}>{r.warningRows} warned</Tag>}
          {r.errorRows > 0 && <Tag color="red" style={{ marginLeft: 6 }}>{r.errorRows} failed</Tag>}
        </>
      ),
    },
    {
      title: 'Read on',
      dataIndex: 'readAt',
      key: 'readAt',
      width: 170,
      render: (v) => (v ? dayjs(v).format('DD-MMM-YYYY HH:mm') : '—'),
    },
    {
      title: '',
      key: 'download',
      width: 120,
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          icon={<DownloadOutlined />}
          href={`/api/v1/files/download/${r.fileId}`}
          target="_blank"
          rel="noreferrer"
        >
          Download
        </Button>
      ),
    },
  ];

  return (
    <Card
      size="small"
      title={(
        <>
          Uploaded reports <Text type="secondary">({reports.length})</Text>
        </>
      )}
      style={{ marginBottom: 16 }}
    >
      <Table
        rowKey="id"
        dataSource={reports}
        columns={columns}
        loading={loading}
        size="small"
        pagination={reports.length > 12 ? { pageSize: 12, showSizeChanger: false } : false}
        locale={{ emptyText: 'No month has a file yet. Read one in above and it will be kept here.' }}
      />
    </Card>
  );
};

export default AttendanceReportList;
