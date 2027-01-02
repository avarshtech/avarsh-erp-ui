import { useState, useEffect, useMemo, useCallback } from 'react';
import { Table, Card, Space, Tag, Segmented } from 'antd';
import { UnorderedListOutlined, TableOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import PermissionGuard from '../../../components/PermissionGuard';
import SearchFilterBar from '../../../components/SearchFilterBar';
import StatusTag from '../../../components/StatusTag';
import EmptyState from '../../../components/EmptyState';
import { ActionButton } from '../../../components/buttons';
import ProductionPoView from '../components/ProductionPoView';
import PoNoLink from '../components/PoNoLink';
import FinishingCoverageMatrix from './FinishingCoverageMatrix';
import useProductionPoList from '../components/useProductionPoList';
import { productionPoQuery, buyerOptions } from '../components/productionPoListQuery';
import { getTablePagination } from '../../../utils/paginationConfig';
import { PRODUCTION_PO_STATUS_CONFIG } from '../../../utils/statusConfig';
import {
  PROD_PO_STATUS, getStatusLabel, getProcessLabel, EDITABLE_STATUSES, PO_TYPE, FINISHING_PROCESSES, isPrintBlocked, PRINT_BLOCKED_TIP,
} from '../../../utils/productionConstants';
import { listFinishingPos, getFinishingPo } from '../../../services/po/production/finishingPoService';
import { getVendors } from '../../../services/po/production/productionLookupService';
import { generateProductionPoPdf } from '../../../utils/productionPoPdfGenerator';
import { useBranchColumn } from '../../../components/branch/BranchField';
import { formatAmount, formatCount } from '../../../utils/formatters';

const STATUS_OPTIONS = Object.values(PROD_PO_STATUS).map((v) => ({ value: v, label: getStatusLabel(v) }));
const PROCESS_OPTIONS = FINISHING_PROCESSES.map((p) => ({ value: p.key, label: p.label }));
// A finishing PO is priced at one Rate/Pc for the whole PO (its items carry no rate), as the view
// and the print price it (U131).
const poValue = (r) => (Number(r.totalPlannedQty) || 0) * (Number(r.vendorRate) || 0);

// view: the By Order (coverage) matrix when 'byOrder'; kept with the filters, so the way back from a PO returns to it
const LIST_FILTERS = { status: undefined, process: undefined, vendor: undefined, buyer: undefined, dateRange: null, view: undefined };
const FILTER_TYPES = { vendor: 'number', dateRange: 'dateRange' };
const BY_ORDER = 'byOrder';
const fetchPage = (q) => listFinishingPos(productionPoQuery(q));

const FinishingPoList = () => {
  const navigate = useNavigate();
  const branchColumn = useBranchColumn();
  const [vendors, setVendors] = useState([]);
  const [view, setView] = useState({ open: false, record: null });
  const openView = useCallback((record) => setView({ open: true, record }), []);
  // Paged on the server, its state in the URL (U154, U177); the header switcher (X-Branch-Id) reloads it
  const { list, orders } = useProductionPoList({
    fetchPage, initialFilters: LIST_FILTERS, filterTypes: FILTER_TYPES, errorText: 'Failed to load Finishing POs',
    getById: getFinishingPo, notFoundText: 'Finishing PO not found', onOpen: openView,
  });
  const { filters, setFilter } = list;
  const byOrder = filters.view === BY_ORDER;
  const buyerOpts = useMemo(() => buyerOptions(orders, list.rows, filters.buyer), [orders, list.rows, filters.buyer]);
  // Clear empties the filters and the search; the view (list or by order) stays
  const clearFilters = () => {
    list.resetFilters();
    if (byOrder) setFilter('view')(BY_ORDER);
  };

  useEffect(() => { getVendors('FINISHING').then(setVendors); }, []);

  const vendorOptions = useMemo(() => vendors.map((v) => ({ value: v.id, label: v.name })), [vendors]);

  const columns = useMemo(() => [
    { title: 'Finishing PO', dataIndex: 'finishingPoNo', width: 150, fixed: 'left',
      render: (v, r) => <PoNoLink text={v} onOpen={() => setView({ open: true, record: r })} /> },
    { title: 'Order', dataIndex: 'orderNo', width: 130 },
    { title: 'Style', dataIndex: 'styleNo', width: 120 },
    { title: 'Buyer', dataIndex: 'buyer', width: 150, ellipsis: true },
    { title: 'Processes', key: 'processes', width: 230,
      render: (_, r) => (
        <Space size={4} wrap>
          {(r.processes || []).map((p) => <Tag key={p.processName} color="blue">{getProcessLabel(p.processName)}</Tag>)}
        </Space>
      ) },
    ...branchColumn,
    { title: 'Vendor', key: 'vendor', width: 160, render: (_, r) => (r.isOutsourced ? r.vendorName : <Tag>In-house</Tag>) },
    { title: 'Order Qty', dataIndex: 'totalOrderQty', width: 100, align: 'right', render: formatCount },
    { title: 'Planned Qty', dataIndex: 'totalPlannedQty', width: 110, align: 'right', render: formatCount },
    { title: 'PO Value', key: 'poValue', width: 120, align: 'right', render: (_, r) => formatAmount(poValue(r), { prefix: '₹ ', minDecimals: 2 }) },
    { title: 'Status', dataIndex: 'status', width: 150, align: 'center',
      render: (s) => <StatusTag status={s} config={PRODUCTION_PO_STATUS_CONFIG} getLabel={getStatusLabel} /> },
    { title: 'Actions', key: 'actions', width: 140, fixed: 'right',
      // a cancelled PO has nothing left to do: open it from its number instead
      render: (_, r) => (r.status === PROD_PO_STATUS.CANCELLED ? null : (
        <Space size={0}>
          <ActionButton action="view" onClick={() => setView({ open: true, record: r })} />
          {/* a PO not yet approved is not printed for a unit or vendor (U149) */}
          <ActionButton action="print" disabled={isPrintBlocked(r.status)}
            tooltip={isPrintBlocked(r.status) ? PRINT_BLOCKED_TIP : undefined}
            onClick={() => generateProductionPoPdf(r, PO_TYPE.FINISHING)} />
          {EDITABLE_STATUSES.includes(r.status) && (
            <PermissionGuard module="finishing-po" operation="update">
              <ActionButton action="edit" onClick={() => navigate(`/purchase-orders/finishing-po/edit/${r.id}`)} />
            </PermissionGuard>
          )}
        </Space>
      )) },
  ], [navigate, branchColumn]);

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Finishing PO">
        <PermissionGuard module="finishing-po" operation="add">
          <ActionButton action="create" text="Generate Finishing POs" onClick={() => navigate('/purchase-orders/finishing-po/new')} />
        </PermissionGuard>
      </PageHeader>

      <Card>
        <Space style={{ marginBottom: 16 }} wrap>
          <Segmented
            value={byOrder ? BY_ORDER : 'list'}
            onChange={(v) => setFilter('view')(v === BY_ORDER ? BY_ORDER : undefined)}
            options={[
              { value: 'list', label: 'All FPOs', icon: <UnorderedListOutlined /> },
              { value: BY_ORDER, label: 'By Order (coverage)', icon: <TableOutlined /> },
            ]}
          />
        </Space>
        <SearchFilterBar
          searchText={list.searchText}
          onSearchChange={(e) => list.setSearchText(e.target.value)}
          searchPlaceholder="Search FPO / order / style / buyer…"
          style={{ marginBottom: 16 }}
          filters={[
            { type: 'select', key: 'status', span: { lg: 3 }, props: { placeholder: 'Status', value: filters.status, onChange: setFilter('status'), options: STATUS_OPTIONS } },
            { type: 'select', key: 'process', span: { lg: 3 }, props: { placeholder: 'Process', value: filters.process, onChange: setFilter('process'), options: PROCESS_OPTIONS } },
            { type: 'select', key: 'vendor', span: { lg: 4 }, props: { placeholder: 'Vendor', value: filters.vendor, onChange: setFilter('vendor'), options: vendorOptions } },
            { type: 'select', key: 'buyer', span: { lg: 4 }, props: { placeholder: 'Buyer', value: filters.buyer, onChange: setFilter('buyer'), options: buyerOpts } },
            { type: 'rangePicker', key: 'date', span: { lg: 6 }, props: { placeholder: ['Start from', 'Start to'], value: filters.dateRange, onChange: setFilter('dateRange') } },
          ]}
          onClear={clearFilters}
          onRefresh={list.load}
        />
        {byOrder ? (
          <FinishingCoverageMatrix data={list.rows} loading={list.loading} onChange={list.onTableChange}
            pagination={getTablePagination({ ...list.pagination, total: list.total }, 'Finishing POs')} />
        ) : (
          <Table
            rowKey="id"
            columns={columns}
            dataSource={list.rows}
            loading={list.loading}
            scroll={{ x: 1550 }}
            pagination={getTablePagination({ ...list.pagination, total: list.total }, 'Finishing POs')}
            onChange={list.onTableChange}
            locale={{ emptyText: <EmptyState title="No Finishing POs" description="Generate from an approved Work Order" /> }}
          />
        )}
      </Card>

      <ProductionPoView
        open={view.open}
        poType={PO_TYPE.FINISHING}
        record={view.record}
        onClose={() => setView({ open: false, record: null })}
        onChanged={list.load}
      />
    </div>
  );
};

export default FinishingPoList;
