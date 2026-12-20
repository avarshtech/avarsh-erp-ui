import { useState, useMemo, useCallback } from 'react';
import { App, Table, Card, Space } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import PermissionGuard from '../../../components/PermissionGuard';
import SearchFilterBar from '../../../components/SearchFilterBar';
import StatusTag from '../../../components/StatusTag';
import EmptyState from '../../../components/EmptyState';
import { ActionButton } from '../../../components/buttons';
import ProductionPoView from '../components/ProductionPoView';
import PoNoLink from '../components/PoNoLink';
import useProductionPoList from '../components/useProductionPoList';
import { productionPoQuery, buyerOptions } from '../components/productionPoListQuery';
import { toastUnlessHandled } from '../../../utils/apiError';
import { getTablePagination } from '../../../utils/paginationConfig';
import { PRODUCTION_PO_STATUS_CONFIG } from '../../../utils/statusConfig';
import {
  PROD_PO_STATUS, getStatusLabel, EDITABLE_STATUSES, PROCESSING_UNIT_OPTIONS, PO_TYPE, isPrintBlocked, PRINT_BLOCKED_TIP,
} from '../../../utils/productionConstants';
import { listWorkOrders, getWorkOrder } from '../../../services/po/production/workOrderService';
import { printWorkOrder } from '../../../utils/workOrderPdfGenerator';
import { useBranchColumn } from '../../../components/branch/BranchField';
import { formatAmount, formatCount, formatDate } from '../../../utils/formatters';
import { woDocsWorkspacePath } from '../../../utils/workOrderDocConstants';

const STATUS_OPTIONS = Object.values(PROD_PO_STATUS).map((v) => ({ value: v, label: getStatusLabel(v) }));
const poValue = (r) => (r.items || []).reduce((s, i) => s + (i.plannedQty || 0) * (i.ratePerPiece || 0), 0);

const LIST_FILTERS = { status: undefined, unitType: undefined, buyer: undefined, dateRange: null };
const FILTER_TYPES = { dateRange: 'dateRange' };
const fetchPage = (q) => listWorkOrders(productionPoQuery(q));

const WorkOrderList = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const branchColumn = useBranchColumn();
  const [view, setView] = useState({ open: false, record: null });
  const openView = useCallback((record) => setView({ open: true, record }), []);
  // Paged on the server, its state in the URL (U154, U177); the header switcher (X-Branch-Id) reloads it
  const { list, orders } = useProductionPoList({
    fetchPage, initialFilters: LIST_FILTERS, filterTypes: FILTER_TYPES, errorText: 'Failed to load Work Orders',
    getById: getWorkOrder, notFoundText: 'Work Order not found', onOpen: openView,
  });
  const { filters, setFilter } = list;
  const buyerOpts = useMemo(() => buyerOptions(orders, list.rows, filters.buyer), [orders, list.rows, filters.buyer]);

  const printRow = useCallback(async (r) => {
    try {
      if (!(await printWorkOrder(r.id))) message.warning('Allow pop-ups for this site to print the work order');
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not prepare the work order print');
    }
  }, [message]);

  const columns = useMemo(() => [
    { title: 'Work Order', dataIndex: 'workOrderNo', width: 150, fixed: 'left',
      render: (v, r) => <PoNoLink text={v} onOpen={() => setView({ open: true, record: r })} /> },
    { title: 'Order', dataIndex: 'orderNo', width: 130 },
    { title: 'Style', dataIndex: 'styleNo', width: 130 },
    { title: 'Buyer', dataIndex: 'buyer', width: 150, ellipsis: true },
    { title: 'Cutting PO', dataIndex: 'cuttingPoNo', width: 150 },
    ...branchColumn,
    { title: 'Processing Unit', dataIndex: 'processingUnitName', width: 180, ellipsis: true },
    { title: 'Start Date', dataIndex: 'plannedStartDate', width: 110, render: (d) => formatDate(d) },
    { title: 'Order Qty', dataIndex: 'totalOrderQty', width: 100, align: 'right', render: formatCount },
    { title: 'Planned Qty', dataIndex: 'totalPlannedQty', width: 110, align: 'right', render: formatCount },
    { title: 'PO Value', key: 'poValue', width: 120, align: 'right', render: (_, r) => formatAmount(poValue(r), { prefix: '₹ ', minDecimals: 2 }) },
    { title: 'Status', dataIndex: 'status', width: 150, align: 'center',
      render: (s) => <StatusTag status={s} config={PRODUCTION_PO_STATUS_CONFIG} getLabel={getStatusLabel} /> },
    { title: 'Actions', key: 'actions', width: 175, fixed: 'right',
      // a cancelled PO has nothing left to do: open it from its number instead
      render: (_, r) => (r.status === PROD_PO_STATUS.CANCELLED ? null : (
        <Space size={0}>
          <ActionButton action="view" onClick={() => setView({ open: true, record: r })} />
          {/* a work order not yet approved is not printed for a unit (U149) */}
          <ActionButton action="print" disabled={isPrintBlocked(r.status)}
            tooltip={isPrintBlocked(r.status) ? PRINT_BLOCKED_TIP : undefined}
            onClick={() => printRow(r)} />
          {/* the Work Order Print and Trims Card made from this work order (CR-WOP-001) */}
          <PermissionGuard module="work-order-docs" operation="view">
            <ActionButton action="custom" icon={<FileTextOutlined />} tooltip="WO Print & Trims Card"
              onClick={() => navigate(woDocsWorkspacePath(r.id))} />
          </PermissionGuard>
          {EDITABLE_STATUSES.includes(r.status) && (
            <PermissionGuard module="work-order" operation="update">
              <ActionButton action="edit" onClick={() => navigate(`/purchase-orders/work-order/edit/${r.id}`)} />
            </PermissionGuard>
          )}
        </Space>
      )) },
  ], [navigate, branchColumn, printRow]);

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Work Orders (Sewing)">
        <PermissionGuard module="work-order" operation="add">
          <ActionButton action="create" text="New Work Order" onClick={() => navigate('/purchase-orders/work-order/new')} />
        </PermissionGuard>
      </PageHeader>

      <Card>
        <SearchFilterBar
          searchText={list.searchText}
          onSearchChange={(e) => list.setSearchText(e.target.value)}
          searchPlaceholder="Search WO / order / style / cutting PO…"
          style={{ marginBottom: 16 }}
          filters={[
            { type: 'select', key: 'status', span: { lg: 3 }, props: { placeholder: 'Status', value: filters.status, onChange: setFilter('status'), options: STATUS_OPTIONS } },
            { type: 'select', key: 'unit', span: { lg: 3 }, props: { placeholder: 'Unit / Vendor', value: filters.unitType, onChange: setFilter('unitType'), options: PROCESSING_UNIT_OPTIONS } },
            { type: 'select', key: 'buyer', span: { lg: 4 }, props: { placeholder: 'Buyer', value: filters.buyer, onChange: setFilter('buyer'), options: buyerOpts } },
            { type: 'rangePicker', key: 'date', span: { lg: 6 }, props: { placeholder: ['Start from', 'Start to'], value: filters.dateRange, onChange: setFilter('dateRange') } },
          ]}
          onClear={list.resetFilters}
          onRefresh={list.load}
        />
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          scroll={{ x: 1600 }}
          pagination={getTablePagination({ ...list.pagination, total: list.total }, 'Work Orders')}
          onChange={list.onTableChange}
          locale={{ emptyText: <EmptyState title="No Work Orders" description="Create one from an approved Cutting PO" /> }}
        />
      </Card>

      <ProductionPoView
        open={view.open}
        poType={PO_TYPE.WORK_ORDER}
        record={view.record}
        onClose={() => setView({ open: false, record: null })}
        onChanged={list.load}
      />
    </div>
  );
};

export default WorkOrderList;
