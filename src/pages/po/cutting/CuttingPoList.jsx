import { useState, useMemo, useCallback } from 'react';
import { Table, Card, Space } from 'antd';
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
import { getTablePagination } from '../../../utils/paginationConfig';
import { PRODUCTION_PO_STATUS_CONFIG } from '../../../utils/statusConfig';
import {
  PROD_PO_STATUS, getStatusLabel, EDITABLE_STATUSES, PROCESSING_UNIT_OPTIONS, PO_TYPE, isPrintBlocked, PRINT_BLOCKED_TIP,
} from '../../../utils/productionConstants';
import { listCuttingPos, getCuttingPo } from '../../../services/po/production/cuttingPoService';
import { generateProductionPoPdf } from '../../../utils/productionPoPdfGenerator';
import { useBranchColumn } from '../../../components/branch/BranchField';

const STATUS_OPTIONS = Object.values(PROD_PO_STATUS).map((v) => ({ value: v, label: getStatusLabel(v) }));
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN') : '—');
const poValue = (r) => (r.items || []).reduce((s, i) => s + (i.plannedQty || 0) * (i.ratePerPiece || 0), 0);

const LIST_FILTERS = { status: undefined, unitType: undefined, buyer: undefined, dateRange: null };
const FILTER_TYPES = { dateRange: 'dateRange' };
const fetchPage = (q) => listCuttingPos(productionPoQuery(q));

const CuttingPoList = () => {
  const navigate = useNavigate();
  const branchColumn = useBranchColumn();
  const [view, setView] = useState({ open: false, record: null });
  const openView = useCallback((record) => setView({ open: true, record }), []);
  // Paged on the server, its state in the URL (U154, U177); the header switcher (X-Branch-Id) reloads it
  const { list, orders } = useProductionPoList({
    fetchPage, initialFilters: LIST_FILTERS, filterTypes: FILTER_TYPES, errorText: 'Failed to load Cutting POs',
    getById: getCuttingPo, notFoundText: 'Cutting PO not found', onOpen: openView,
  });
  const { filters, setFilter } = list;
  const buyerOpts = useMemo(() => buyerOptions(orders, list.rows, filters.buyer), [orders, list.rows, filters.buyer]);

  const columns = useMemo(() => [
    { title: 'Cutting PO', dataIndex: 'cuttingPoNo', width: 150, fixed: 'left',
      render: (v, r) => <PoNoLink text={v} onOpen={() => setView({ open: true, record: r })} /> },
    { title: 'Order', dataIndex: 'orderNo', width: 130 },
    { title: 'Style', dataIndex: 'styleNo', width: 130 },
    { title: 'Buyer', dataIndex: 'buyer', width: 150, ellipsis: true },
    { title: 'Cut Date', dataIndex: 'plannedCutDate', width: 110, render: fmtDate },
    { title: 'Order Qty', dataIndex: 'totalOrderQty', width: 100, align: 'right', render: (v) => (v || 0).toLocaleString('en-IN') },
    { title: 'Planned Qty', dataIndex: 'totalPlannedQty', width: 110, align: 'right', render: (v) => (v || 0).toLocaleString('en-IN') },
    { title: 'PO Value', key: 'poValue', width: 120, align: 'right', render: (_, r) => `₹ ${poValue(r).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` },
    ...branchColumn,
    { title: 'Processing Unit', dataIndex: 'processingUnitName', width: 180, ellipsis: true },
    { title: 'Status', dataIndex: 'status', width: 150, align: 'center',
      render: (s) => <StatusTag status={s} config={PRODUCTION_PO_STATUS_CONFIG} getLabel={getStatusLabel} /> },
    { title: 'Actions', key: 'actions', width: 140, fixed: 'right',
      // a cancelled PO has nothing left to do: open it from its number instead
      render: (_, r) => (r.status === PROD_PO_STATUS.CANCELLED ? null : (
        <Space size={0}>
          <ActionButton action="view" onClick={() => setView({ open: true, record: r })} />
          {/* a PO not yet approved is not printed for a unit (U149) */}
          <ActionButton action="print" disabled={isPrintBlocked(r.status)}
            tooltip={isPrintBlocked(r.status) ? PRINT_BLOCKED_TIP : undefined}
            onClick={() => generateProductionPoPdf(r, PO_TYPE.CUTTING)} />
          {EDITABLE_STATUSES.includes(r.status) && (
            <PermissionGuard module="cutting-po" operation="update">
              <ActionButton action="edit" onClick={() => navigate(`/purchase-orders/cutting-po/edit/${r.id}`)} />
            </PermissionGuard>
          )}
        </Space>
      )) },
  ], [navigate, branchColumn]);

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Cutting PO">
        <PermissionGuard module="cutting-po" operation="add">
          <ActionButton action="create" text="New Cutting PO" onClick={() => navigate('/purchase-orders/cutting-po/new')} />
        </PermissionGuard>
      </PageHeader>

      <Card>
        <SearchFilterBar
          searchText={list.searchText}
          onSearchChange={(e) => list.setSearchText(e.target.value)}
          searchPlaceholder="Search PO / order / style / buyer…"
          style={{ marginBottom: 16 }}
          filters={[
            { type: 'select', key: 'status', span: { lg: 3 }, props: { placeholder: 'Status', value: filters.status, onChange: setFilter('status'), options: STATUS_OPTIONS } },
            { type: 'select', key: 'unit', span: { lg: 3 }, props: { placeholder: 'Unit / Vendor', value: filters.unitType, onChange: setFilter('unitType'), options: PROCESSING_UNIT_OPTIONS } },
            { type: 'select', key: 'buyer', span: { lg: 4 }, props: { placeholder: 'Buyer', value: filters.buyer, onChange: setFilter('buyer'), options: buyerOpts } },
            { type: 'rangePicker', key: 'date', span: { lg: 6 }, props: { placeholder: ['Cut from', 'Cut to'], value: filters.dateRange, onChange: setFilter('dateRange') } },
          ]}
          onClear={list.resetFilters}
          onRefresh={list.load}
        />
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          scroll={{ x: 1450 }}
          pagination={getTablePagination({ ...list.pagination, total: list.total }, 'Cutting POs')}
          onChange={list.onTableChange}
          locale={{ emptyText: <EmptyState title="No Cutting POs" description="Create one from a confirmed order" /> }}
        />
      </Card>

      <ProductionPoView
        open={view.open}
        poType={PO_TYPE.CUTTING}
        record={view.record}
        onClose={() => setView({ open: false, record: null })}
        onChanged={list.load}
      />
    </div>
  );
};

export default CuttingPoList;
