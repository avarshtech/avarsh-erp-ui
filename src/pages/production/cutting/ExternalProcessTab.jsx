import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Card, Segmented, Table, Space, Tag } from 'antd';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { ActionButton } from '../../../components/buttons';
import EmptyState from '../../../components/EmptyState';
import RecordLink from '../../../components/RecordLink';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import {
  pagePanelIssues, pagePanelChecks, pageProcessReturns, getCutPos,
} from '../../../services/production/cuttingService';
import CuttingStatusTag from './CuttingStatusTag';
import PanelIssueDrawer from './PanelIssueDrawer';
import ProcessReturnDrawer from './ProcessReturnDrawer';
import { CUTTING, can } from '../shared/productionRights';
import { toastUnlessHandled } from '../../../utils/apiError';

const NO_FILTERS = {};

/** FR-08/09/10 — panels sent to printing/embroidery/washing, checked and received back. Each register pages on the server. */
const ExternalProcessTab = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [view, setView] = useState('Issue to Other Vendor');
  const issues = useServerList(pagePanelIssues, NO_FILTERS, 'Failed to load panel issues');
  const checks = useServerList(pagePanelChecks, NO_FILTERS, 'Failed to load panel checks');
  const returns = useServerList(pageProcessReturns, NO_FILTERS, 'Failed to load vendor receipts');
  const [cutPos, setCutPos] = useState([]);
  const [issueOpen, setIssueOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const canAdd = can(CUTTING, 'add');
  const canUpdate = can(CUTTING, 'update');

  useEffect(() => {
    getCutPos().then(setCutPos).catch((e) => toastUnlessHandled(message, e, 'Failed to load Cut POs'));
  }, [message]);

  // A save changes the issues (their pending and status) as well as the register it adds to.
  const reloadIssues = issues.load;
  const reloadReturns = returns.load;
  const afterIssue = useCallback(() => { setIssueOpen(false); reloadIssues(); }, [reloadIssues]);
  const afterReturn = useCallback(() => { setReturnOpen(false); reloadReturns(); reloadIssues(); }, [reloadReturns, reloadIssues]);

  const issueColumns = useMemo(() => [
    { title: 'Panel PO #', dataIndex: 'panelPoNo', width: 160, render: (v) => <code>{v}</code> },
    { title: 'Process', dataIndex: 'processName', width: 140, render: (v) => <Tag color="geekblue">{v}</Tag> },
    { title: 'Cut PO', dataIndex: 'cuttingPoNo', width: 150 },
    { title: 'Cut Panel PO', dataIndex: 'jobWorkPoNo', width: 150, render: (v) => v || '—' },
    { title: 'Vendor', dataIndex: 'vendorName', width: 160, ellipsis: true, render: (v) => v || '—' },
    { title: 'Date', dataIndex: 'issueDate', width: 110, render: (v) => dayjs(v).format('DD-MMM-YYYY') },
    {
      title: 'Panels', dataIndex: 'lines', width: 260,
      render: (lines) => lines.map((l) => <Tag key={l.id}>{[l.color, l.panel, l.size].filter(Boolean).join(' ')} × {l.issueQty}</Tag>),
    },
    { title: 'Issued Qty', dataIndex: 'totalIssuedQty', width: 100, align: 'center', render: (v) => <strong>{v}</strong> },
    { title: 'Pending', dataIndex: 'totalPendingQty', width: 100, align: 'center', render: (v) => (v > 0 ? <strong style={{ color: 'var(--warning-color)' }}>{v}</strong> : 0) },
    { title: 'Status', dataIndex: 'status', width: 160, render: (v) => <CuttingStatusTag status={v} /> },
  ], []);

  const checkColumns = useMemo(() => [
    { title: 'Check #', dataIndex: 'id', width: 90, align: 'center', render: (v) => <RecordLink text={`PC-${String(v).padStart(3, '0')}`} onClick={() => navigate(`/production/cutting/panel-check/${v}`)} /> },
    { title: 'Process', dataIndex: 'processName', width: 140, render: (v) => <Tag color="geekblue">{v}</Tag> },
    { title: 'Cut PO', dataIndex: 'cuttingPoNo', width: 150 },
    { title: 'Date', dataIndex: 'checkDate', width: 110, render: (v) => dayjs(v).format('DD-MMM-YYYY') },
    { title: 'Ranges Checked', key: 'rows', width: 120, align: 'center', render: (_, r) => r.rows.length },
    {
      title: 'Verified', key: 'verified', width: 100, align: 'center',
      render: (_, r) => `${r.rows.filter((x) => x.verified).length} / ${r.rows.length}`,
    },
    { title: 'Status', dataIndex: 'status', width: 110, render: (v) => <CuttingStatusTag status={v} /> },
    {
      title: 'Actions', key: 'act', width: 90, fixed: 'right', align: 'center',
      // Without the right to change it, the check opens read-only
      render: (_, r) => <ActionButton action={canUpdate ? 'edit' : 'view'} size="small" onClick={() => navigate(`/production/cutting/panel-check/${r.id}`)} />,
    },
  ], [navigate, canUpdate]);

  const returnColumns = useMemo(() => [
    { title: 'Return DC #', dataIndex: 'returnDcNo', width: 170, render: (v) => <code>{v}</code> },
    { title: 'Cut PO', dataIndex: 'cuttingPoNo', width: 150 },
    { title: 'Date', dataIndex: 'returnDate', width: 110, render: (v) => dayjs(v).format('DD-MMM-YYYY') },
    {
      title: 'Returned', key: 'ret', width: 100, align: 'center',
      render: (_, r) => <strong>{r.totalReturnQty}</strong>,
    },
    { title: 'Rejected', dataIndex: 'totalRejectedQty', width: 90, align: 'center', render: (v) => (v > 0 ? <span style={{ color: 'var(--error-color)' }}>{v}</span> : 0) },
    { title: 'Vendor DC', dataIndex: 'vendorDcNo', width: 130, render: (v) => v || '—' },
    {
      title: 'Outstanding', key: 'diff', width: 110, align: 'center',
      render: (_, r) => {
        const diff = r.totalShortfallQty;
        return diff > 0 ? <span style={{ color: 'var(--error-color)', fontWeight: 600 }}>{diff}</span> : 0;
      },
    },
    { title: 'Issue Status', dataIndex: 'issueStatus', width: 160, render: (v) => <CuttingStatusTag status={v} /> },
  ], []);

  // Each tab carries its own create button, so only the one for the records on screen shows — to a user who may add.
  const tables = {
    'Issue to Other Vendor': {
      columns: issueColumns, list: issues, empty: 'No panels issued to other vendors yet',
      action: canAdd && <ActionButton action="create" text="Issue to Other Vendor" onClick={() => setIssueOpen(true)} />,
    },
    'Panel Checks': {
      columns: checkColumns, list: checks, empty: 'No post-process panel checks yet',
      action: canAdd && <ActionButton action="create" text="Panel Check" onClick={() => navigate('/production/cutting/panel-check/new')} />,
    },
    'Receive from Vendor': {
      columns: returnColumns, list: returns, empty: 'No receipts back from vendors yet',
      action: canAdd && <ActionButton action="create" text="Receive from Vendor" onClick={() => setReturnOpen(true)} />,
    },
  };
  const active = tables[view];

  return (
    <Card>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
        <Segmented options={Object.keys(tables)} value={view} onChange={setView} />
        {active.action}
      </Space>
      <Table rowKey="id" size="small" columns={active.columns} dataSource={active.list.rows} loading={active.list.loading}
        onChange={active.list.onTableChange}
        scroll={{ x: 1000 }} pagination={getTablePagination({ ...active.list.pagination, total: active.list.total }, 'records')}
        locale={{ emptyText: <EmptyState title={active.empty} description="Panels must be checked (FR-09) before they re-enter bundling" /> }} />
      <PanelIssueDrawer open={issueOpen} cutPos={cutPos}
        onClose={() => setIssueOpen(false)} onSaved={afterIssue} />
      <ProcessReturnDrawer open={returnOpen}
        onClose={() => setReturnOpen(false)} onSaved={afterReturn} />
    </Card>
  );
};

export default ExternalProcessTab;
