import { Card, Table, Button, Tag, Typography, Popconfirm, Space } from 'antd';
import { DownloadOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { hasPermission } from '../../../utils/permissions';

const { Text } = Typography;

/**
 * The months this unit already has a file for.
 *
 * <p>A month's export used to be read once and then gone, so a payslip queried half a year later
 * had no document behind it. Every file that has been read is listed here with what the read made
 * of it, and the original is a click away.</p>
 */
const AttendanceReportList = ({ reports, loading, onDelete, onDownload, downloading }) => {
  const canDelete = hasPermission('hr-attendance', 'delete');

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
      key: 'actions',
      width: canDelete ? 210 : 120,
      render: (_, r) => (
        <Space size={0}>
          {/* Fetched, not linked. A bare href is relative to the web app rather than the API, so
              it asked the SPA for /api/v1/... and got index.html back - the whole application
              loading again in a new tab. A link also cannot carry the bearer token the file
              endpoint needs. Going through the client does both and names the file as it was
              uploaded. */}
          <Button
            type="link"
            size="small"
            icon={<DownloadOutlined />}
            loading={downloading === r.id}
            onClick={() => onDownload?.(r)}
          >
            Download
          </Button>
          {/* Asked for by name and by month, and saying plainly what it does not touch: "delete
              the November report" reads as if November's attendance went with it. It does not. */}
          {canDelete && (
            <Popconfirm
              title={`Remove ${r.monthName} ${r.year}'s file?`}
              description={(
                <span style={{ maxWidth: 320, display: 'inline-block' }}>
                  {r.originalFilename} is deleted and cannot be downloaded again.
                  The attendance already saved from it is not changed.
                </span>
              )}
              okText="Remove"
              okButtonProps={{ danger: true }}
              onConfirm={() => onDelete?.(r)}
            >
              <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                Remove
              </Button>
            </Popconfirm>
          )}
        </Space>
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
