import { useMemo } from 'react';
import { Card, Table, Space } from 'antd';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { ActionButton } from '../../../components/buttons';
import EmptyState from '../../../components/EmptyState';
import RecordLink from '../../../components/RecordLink';
import { getTablePagination } from '../../../utils/paginationConfig';
import { formatNumber } from '../../../utils/formatters';
import useServerList from '../../../hooks/useServerList';
import { pageLayAudits } from '../../../services/production/cuttingService';
import CuttingStatusTag from './CuttingStatusTag';
import { CUTTING, can } from '../shared/productionRights';

const NO_FILTERS = {};

/** FR-03 — spreading records: rolls used, plies, weight per lay and variance. Paged on the server. */
const LayAuditList = () => {
  const navigate = useNavigate();
  const list = useServerList(pageLayAudits, NO_FILTERS, 'Failed to load lay audits');
  const canAdd = can(CUTTING, 'add');
  const canUpdate = can(CUTTING, 'update');

  const columns = useMemo(() => [
    {
      title: 'Marker #', dataIndex: 'markerNo', width: 120, align: 'center',
      render: (v, r) => <RecordLink text={v || r.layRef} onClick={() => navigate(`/production/cutting/lay-audit/${r.id}`)} />,
    },
    { title: 'Lay #', dataIndex: 'layRef', width: 90, align: 'center' },
    { title: 'Cut PO', dataIndex: 'cuttingPoNo', width: 150 },
    { title: 'Date', dataIndex: 'layDate', width: 110, render: (v) => dayjs(v).format('DD-MMM-YYYY') },
    { title: 'Length (m)', dataIndex: 'layLength', width: 100, align: 'right' },
    { title: 'Rolls', key: 'rolls', width: 70, align: 'center', render: (_, r) => r.rolls.length },
    {
      title: 'Total Lays', key: 'lays', width: 90, align: 'center',
      render: (_, r) => r.rolls.reduce((s, x) => s + (x.numLays || 0), 0),
    },
    {
      title: 'Weight Used', key: 'used', width: 130, align: 'right',
      render: (_, r) => `${formatNumber(r.totalLayWeight, 3)} ${r.uom || ''}`,
    },
    {
      title: 'Short / Excess', key: 'var', width: 140, align: 'right',
      render: (_, r) => (
        <span style={{ color: r.totalVariance > 0 ? 'var(--error-color)' : 'var(--success-color)', fontWeight: 600 }}>
          {formatNumber(r.totalVariance, 3)}
        </span>
      ),
    },
    { title: 'Status', dataIndex: 'status', width: 110, render: (v) => <CuttingStatusTag status={v} /> },
    {
      title: 'Actions', key: 'act', width: 90, fixed: 'right', align: 'center',
      // Without the right to change it, the record opens read-only
      render: (_, r) => <ActionButton action={canUpdate ? 'edit' : 'view'} size="small" onClick={() => navigate(`/production/cutting/lay-audit/${r.id}`)} />,
    },
  ], [navigate, canUpdate]);

  return (
    <Card>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
        <span style={{ color: 'var(--text-secondary)' }}>Positive variance = fabric shortage (red), negative = excess left on roll (green).</span>
        {canAdd && <ActionButton action="create" text="New Lay Audit" onClick={() => navigate('/production/cutting/lay-audit/new')} />}
      </Space>
      <Table rowKey="id" size="small" columns={columns} dataSource={list.rows} loading={list.loading}
        onChange={list.onTableChange}
        scroll={{ x: 1050 }} pagination={getTablePagination({ ...list.pagination, total: list.total }, 'lays')}
        locale={{ emptyText: <EmptyState title="No lay audits" description="Record the first spread once fabric is relaxed" /> }} />
    </Card>
  );
};

export default LayAuditList;
