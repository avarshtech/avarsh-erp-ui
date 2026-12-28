import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Card, Segmented, Table, Space, Tag } from 'antd';
import dayjs from 'dayjs';
import { ActionButton } from '../../../components/buttons';
import EmptyState from '../../../components/EmptyState';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import { bundlePager, pageBundleIssues, getCutPos } from '../../../services/production/cuttingService';
import CuttingStatusTag from './CuttingStatusTag';
import BundlingDrawer from './BundlingDrawer';
import BundleIssueDrawer from './BundleIssueDrawer';
import BundleTicketPreview from './BundleTicketPreview';
import { CUTTING, can } from '../shared/productionRights';
import { toastUnlessHandled } from '../../../utils/apiError';
import { printSaved } from './printSaved';

const NO_FILTERS = {};
/** The bundle list's 12 rows a page, as before it paged on the server. */
const BUNDLE_LIST_OPTIONS = { pageSize: 12 };

/** FR-06 + FR-07 — bundle generation, QR tickets and issue to sewing lines. Bundles and issues page on the server. */
const BundlingTab = () => {
  const { message } = App.useApp();
  const [view, setView] = useState('Bundles');
  // One pager per tab: on an API without the bundle search it holds the full list between page changes
  const [pager] = useState(bundlePager);
  const bundles = useServerList(pager.page, NO_FILTERS, 'Failed to load bundles', BUNDLE_LIST_OPTIONS);
  const reloadBundles = bundles.load;
  const issues = useServerList(pageBundleIssues, NO_FILTERS, 'Failed to load bundle issues');
  const reloadIssues = issues.load;
  const [cutPos, setCutPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bundlingOpen, setBundlingOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [ticket, setTicket] = useState(null);
  const canAdd = can(CUTTING, 'add');

  // The Cut POs name each bundle's PO; the bundles page on their own (U271)
  const loadCutPos = useCallback(async () => {
    setLoading(true);
    try {
      setCutPos(await getCutPos());
    } catch (e) { toastUnlessHandled(message, e, 'Failed to load bundles'); } finally { setLoading(false); }
  }, [message]);

  useEffect(() => { loadCutPos(); }, [loadCutPos]);

  const load = useCallback(() => { loadCutPos(); pager.forget(); reloadBundles(); }, [loadCutPos, pager, reloadBundles]);

  const poOf = useCallback((id) => cutPos.find((p) => p.id === id), [cutPos]);

  // The issue note again, for one that did not print when the bundles were issued
  const printIssueNote = useCallback(async (issue) => {
    const printed = await printSaved(null, (prints, org) => prints.bundleIssueNoteHtml({
      issue, bundles: issue.bundles || [], cutPo: poOf(issue.cuttingPoId), org,
    }));
    if (!printed) message.warning(`${issue.issueNo}: the issue note could not be printed.`);
  }, [poOf, message]);

  const bundleColumns = useMemo(() => [
    { title: 'Bundle #', dataIndex: 'bundleNo', width: 90, align: 'center', render: (v) => <strong>B-{v}</strong> },
    { title: 'Cut PO', dataIndex: 'cuttingPoId', width: 150, render: (v) => poOf(v)?.cutPoNo || '—' },
    { title: 'Size', dataIndex: 'size', width: 70, align: 'center' },
    { title: 'Pieces', dataIndex: 'qty', width: 80, align: 'center' },
    { title: 'Serial Range', dataIndex: 'range', width: 110, align: 'center', render: (v) => <code>{v}</code> },
    { title: 'Status', dataIndex: 'status', width: 150, render: (v) => <CuttingStatusTag status={v} /> },
    {
      title: 'Ticket', key: 'ticket', width: 90, align: 'center', fixed: 'right',
      render: (_, r) => <ActionButton action="print" size="small" onClick={() => setTicket({ bundle: r, po: poOf(r.cuttingPoId) })} />,
    },
  ], [poOf]);

  const issueColumns = useMemo(() => [
    { title: 'Issue #', dataIndex: 'issueNo', width: 170, render: (v) => <code>{v}</code> },
    { title: 'Work Order', dataIndex: 'workOrderNo', width: 150 },
    { title: 'Cut PO', dataIndex: 'cuttingPoNo', width: 150 },
    { title: 'Date', dataIndex: 'issueDate', width: 110, render: (v) => dayjs(v).format('DD-MMM-YYYY') },
    {
      title: 'Bundles', dataIndex: 'bundles', width: 220,
      render: (rows) => (rows || []).map((b) => <Tag key={b.id}>B-{b.bundleNo} ({b.size})</Tag>),
    },
    { title: 'Total Pieces', dataIndex: 'totalPcs', width: 110, align: 'center', render: (v) => <strong>{v}</strong> },
    { title: 'Issued By', dataIndex: 'issuedBy', width: 130 },
    {
      title: 'Note', key: 'note', width: 80, align: 'center', fixed: 'right',
      render: (_, r) => <ActionButton action="print" size="small" onClick={() => printIssueNote(r)} />,
    },
  ], [printIssueNote]);

  return (
    <Card>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
        <Segmented options={['Bundles', 'Issues to Sewing']} value={view} onChange={setView} />
        {canAdd && (
          <Space>
            <ActionButton action="create" text="Generate Bundles" onClick={() => setBundlingOpen(true)} />
            <ActionButton action="send" text="Issue to Sewing" onClick={() => setIssueOpen(true)} />
          </Space>
        )}
      </Space>
      {view === 'Bundles' ? (
        <Table rowKey="id" size="small" columns={bundleColumns} dataSource={bundles.rows}
          loading={loading || bundles.loading} onChange={bundles.onTableChange}
          scroll={{ x: 850 }} pagination={getTablePagination({ ...bundles.pagination, total: bundles.total }, 'bundles')}
          locale={{ emptyText: <EmptyState title="No bundles" description="Generate bundles once TMB check has passed" /> }} />
      ) : (
        <Table rowKey="id" size="small" columns={issueColumns} dataSource={issues.rows} loading={issues.loading}
          onChange={issues.onTableChange}
          scroll={{ x: 1080 }} pagination={getTablePagination({ ...issues.pagination, total: issues.total }, 'issues')}
          locale={{ emptyText: <EmptyState title="No bundle issues" description="Issue verified bundles to a sewing line" /> }} />
      )}
      <BundlingDrawer open={bundlingOpen} cutPos={cutPos}
        onClose={() => setBundlingOpen(false)} onSaved={() => { setBundlingOpen(false); load(); }} />
      <BundleIssueDrawer open={issueOpen} cutPos={cutPos}
        onClose={() => setIssueOpen(false)} onSaved={() => { setIssueOpen(false); load(); reloadIssues(); }} />
      <BundleTicketPreview ticket={ticket} onClose={() => setTicket(null)} />
    </Card>
  );
};

export default BundlingTab;
