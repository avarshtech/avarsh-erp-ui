import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { App, Table, Card, Space, Input, DatePicker, Row, Col, Tag } from 'antd';
import { SearchOutlined, ScissorOutlined, ClockCircleOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { hasPermission } from '../../../utils/permissions';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import StatCard from '../../../components/StatCard';
import RecordLink from '../../../components/RecordLink';
import EmptyState from '../../../components/EmptyState';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import { listIssues, getIssueCuttingPos } from '../../../services/inventory/materialIssueService';
import { formatNumber } from '../../../utils/formatters';
import { generateFabricIssueSlipPdf } from '../../../utils/issueSlipPdfGenerator';
import IssueViewDrawer from './IssueViewDrawer';
import CancelIssueModal from './CancelIssueModal';
import { useBranch } from '../../../context/BranchContext';
import { useBranchColumn } from '../../../components/branch/BranchField';

const { RangePicker } = DatePicker;
const ISSUE_FILTERS = { dateRange: null };

const FabricIssueList = ({ embedded = false }) => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  // The header switcher filters the register server-side (X-Branch-Id); reload when it changes
  const { activeBranchId } = useBranch();
  const branchColumn = useBranchColumn();

  const [pendingCuttingPOCount, setPendingCuttingPOCount] = useState(0);
  const [viewDrawer, setViewDrawer] = useState({ open: false, record: null });
  const [cancelModal, setCancelModal] = useState({ open: false, record: null });

  // Paged, searched and date-filtered on the server: the register used to load the newest 25 issues
  // and page, search and date-filter only those (U220). The working branch is sent as well as the
  // X-Branch-Id header, so a branch switch reloads the list.
  const fetchPage = useCallback(({ page, size, search, dateRange }) => listIssues('FABRIC', {
    page: page - 1, size, search,
    dateFrom: dateRange?.[0]?.format('YYYY-MM-DD'),
    dateTo: dateRange?.[1]?.format('YYYY-MM-DD'),
    branchId: activeBranchId ?? undefined,
  }).then((res) => ({ content: res?.content || [], totalElements: res?.totalElements ?? 0 })), [activeBranchId]);
  const list = useServerList(fetchPage, ISSUE_FILTERS, 'Failed to load fabric issues');
  const { load: loadData, goToFirstPage, searchText, setSearchText, setFilter } = list;

  const lastBranch = useRef(activeBranchId);
  useEffect(() => {
    if (lastBranch.current === activeBranchId) return;
    lastBranch.current = activeBranchId;
    goToFirstPage();
  }, [activeBranchId, goToFirstPage]);

  useEffect(() => {
    getIssueCuttingPos()
      .then((res) => setPendingCuttingPOCount(res.totalElements ?? (res.content || []).length))
      .catch(() => { /* non-blocking */ });
  }, []);


  // A blocked pop-up is said, not left to look like nothing happened (U247)
  const printSlip = useCallback(async (record) => {
    if ((await generateFabricIssueSlipPdf(record)) === false) message.warning('Allow pop-ups to print the issue slip');
  }, [message]);

  const columns = useMemo(() => [
    { title: 'Issue #', dataIndex: 'issueNumber', key: 'issueNumber', width: 160, align: 'center', render: (val, record) => <RecordLink text={val} onClick={() => setViewDrawer({ open: true, record })} /> },
    { title: 'Date', dataIndex: 'issueDate', key: 'issueDate', width: 120, align: 'center', render: (v) => dayjs(v).format('DD-MMM-YYYY') },
    ...branchColumn,
    { title: 'Cutting PO', dataIndex: 'cuttingPO', key: 'cuttingPO', width: 170, align: 'center' },
    { title: 'Style', dataIndex: 'style', key: 'style', width: 130, align: 'center' },
    { title: 'Fabric', dataIndex: 'fabric', key: 'fabric', width: 180, align: 'center', ellipsis: true },
    { title: 'Rolls', dataIndex: 'rollsIssued', key: 'rollsIssued', width: 80, align: 'center' },
    { title: 'Issued Qty', dataIndex: 'totalWeight', key: 'totalWeight', width: 140, align: 'center', render: (v, r) => `${formatNumber(v, 1)} ${r.uom || 'kg'}` },
    { title: 'BOM Req', dataIndex: 'bomRequired', key: 'bomRequired', width: 130, align: 'center', render: (v, r) => `${formatNumber(v, 1)} ${r.uom || 'kg'}` },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 110, align: 'center',
      render: (s) => s === 'CANCELLED'
        ? <Tag color="default" style={{ textDecoration: 'line-through' }}>Cancelled</Tag>
        : <Tag color="success">Completed</Tag>,
    },
    {
      title: 'Actions', key: 'actions', width: 120, fixed: 'right', align: 'center',
      render: (_, record) => (
        <Space size={4}>
          <ActionButton action="view" size="small" onClick={() => setViewDrawer({ open: true, record })} />
          {record.status !== 'CANCELLED' && (
            <ActionButton action="print" size="small" onClick={() => printSlip(record)} />
          )}
          {record.status !== 'CANCELLED' && hasPermission('inventory-issue', 'update') && (
            <ActionButton action="cancel" size="small" onClick={() => setCancelModal({ open: true, record })} />
          )}
        </Space>
      ),
    },
  ], [branchColumn, printSlip]);

  const drawer = (
    <>
      <IssueViewDrawer
        open={viewDrawer.open}
        onClose={() => setViewDrawer({ open: false, record: null })}
        record={viewDrawer.record}
        type="fabric"
      />
      <CancelIssueModal
        open={cancelModal.open}
        record={cancelModal.record}
        onClose={() => setCancelModal({ open: false, record: null })}
        onCancelled={loadData}
      />
    </>
  );

  const content = (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={12} md={12}>
          <StatCard title="Total Issues" value={list.total} color="var(--primary-color)" icon={<ScissorOutlined />} />
        </Col>
        <Col xs={12} sm={12} md={12}>
          <StatCard title="Pending Issues" value={pendingCuttingPOCount} color="var(--warning-color)" icon={<ClockCircleOutlined />} />
        </Col>
      </Row>

      <Card>
        <Space wrap style={{ marginBottom: 16 }}>
          <Input
            placeholder="Search issues..."
            prefix={<SearchOutlined />}
            style={{ width: 250 }}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
          />
          <RangePicker style={{ width: 280 }} value={list.filters.dateRange} onChange={setFilter('dateRange')} />
        </Space>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          onChange={list.onTableChange}
          scroll={{ x: 1300 }}
          pagination={getTablePagination({ ...list.pagination, total: list.total }, 'fabric issues')}
          locale={{ emptyText: <EmptyState title="No fabric issues found" description="Create a new fabric issue to get started" /> }}
        />
      </Card>
      {drawer}
    </>
  );

  if (embedded) return content;

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Fabric Issue">
        {hasPermission('inventory-issue', 'add') && (
          <ActionButton action="create" text="New Fabric Issue" onClick={() => navigate('/inventory/issue/fabric/new')} />
        )}
      </PageHeader>
      {content}
    </div>
  );
};

export default FabricIssueList;
