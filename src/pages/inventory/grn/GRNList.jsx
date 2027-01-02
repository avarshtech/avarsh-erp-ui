import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { App, Table, Card, Space, Input, DatePicker, Select, Row, Col } from 'antd';
import { SearchOutlined, InboxOutlined, DollarOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { hasPermission } from '../../../utils/permissions';
import PermissionGuard from '../../../components/PermissionGuard';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import StatCard from '../../../components/StatCard';
import EmptyState from '../../../components/EmptyState';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import { GRN_STATUS } from '../../../utils/inventoryConstants';
import { getGRNList, deleteDraftGRN, getFabricGRN } from '../../../services/inventory/inventoryService';
import getGRNListColumns from './GRNListColumns';
import GRNViewModal from './GRNViewModal';
import CancelGRNModal from './CancelGRNModal';
import { toastUnlessHandled } from '../../../utils/apiError';

const { RangePicker } = DatePicker;

const STATUS_OPTIONS = Object.entries(GRN_STATUS).map(([, value]) => ({
  label: value.replace(/_/g, ' '),
  value,
}));

const TYPE_OPTIONS = [
  { label: 'Fabric', value: 'Fabric' },
  { label: 'Accessories', value: 'Accessories' },
];

const GRN_FILTERS = { type: undefined, status: undefined, dateRange: null };
// With no column sorter the list is newest first (id descending), as it always was.
const GRN_LIST_OPTIONS = {
  defaultSort: { field: 'id', order: 'descend' },
  urlState: true,
  filterTypes: { dateRange: 'dateRange' },
};

const GRNList = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();

  const [apiStats, setApiStats] = useState(null);
  const [viewDrawer, setViewDrawer] = useState({ open: false, grn: null });

  // Paged, sorted, searched and filtered on the server: the list used to load the newest 100 GRNs of the
  // year and page only those, and searched on every keystroke with no guard against a late answer
  // (U230, U231). The stat cards come with each answer; only the latest request's are kept.
  const latestStats = useRef(0);
  const fetchPage = useCallback(async ({ page, size, search, sort, direction, type, status, dateRange }) => {
    const mine = ++latestStats.current;
    const res = await getGRNList({
      page: page - 1, size, search, sort, direction,
      type: type || undefined,
      status: status || undefined,
      dateStart: dateRange?.[0]?.format('YYYY-MM-DD'),
      dateEnd: dateRange?.[1]?.format('YYYY-MM-DD'),
    });
    if (mine === latestStats.current) setApiStats(res.stats || null);
    return res;
  }, []);
  const list = useServerList(fetchPage, GRN_FILTERS, 'Failed to load GRN list', GRN_LIST_OPTIONS);
  const { load: loadData, sortOrderFor } = list;

  const handleView = useCallback((record) => {
    setViewDrawer({ open: true, grn: record });
  }, []);

  // Deep link from approval notifications / My Approvals inbox (?viewId=X)
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const viewId = searchParams.get('viewId');
    if (!viewId) return;
    getFabricGRN(viewId)
      .then((grn) => setViewDrawer({ open: true, grn }))
      .catch((e) => toastUnlessHandled(message, e, 'GRN not found'));
    searchParams.delete('viewId');
    setSearchParams(searchParams, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleEdit = useCallback(
    (record) => {
      const prefix = record.type === 'Fabric' ? '/inventory/grn/fabric/edit' : '/inventory/grn/accessories/edit';
      navigate(`${prefix}/${record.id}`);
    },
    [navigate],
  );

  const handleDelete = useCallback(
    async (record) => {
      try {
        await deleteDraftGRN(record.id, record.type);
        message.success(`${record.grnNumber} deleted`);
        loadData();
      } catch (e) {
        toastUnlessHandled(message, e, 'Failed to delete GRN');
      }
    },
    [message, loadData],
  );

  const [cancelModal, setCancelModal] = useState({ open: false, record: null });
  const handleCancel = useCallback((record) => setCancelModal({ open: true, record }), []);

  const columns = useMemo(
    () => getGRNListColumns({
      onView: handleView,
      onEdit: handleEdit,
      onDelete: handleDelete,
      onCancel: handleCancel,
      // Cancelling a posted GRN and deleting a draft are different acts. Cancel
      // used to run on the delete right while Delete itself was ungated.
      canCancel: hasPermission('inventory', 'cancel'),
      canDelete: hasPermission('inventory', 'delete'),
      sortOrderFor,
    }),
    [handleView, handleEdit, handleDelete, handleCancel, sortOrderFor],
  );

  // Stats come from the paginated API response (computed server-side across
  // the full financial year by default, or the filter range when applied).
  // If the API hasn't returned them yet (first load in flight, or older
  // backend), we fall back to the page's count and value so the cards never go blank.
  const stats = useMemo(() => {
    if (apiStats) {
      return {
        total: apiStats.totalGrns || 0,
        totalAmount: Number(apiStats.totalValue ?? apiStats.monthValue ?? 0),
      };
    }
    const totalAmount = list.rows.reduce((sum, g) => sum + (g.totalAmount || 0), 0);
    return { total: list.total, totalAmount };
  }, [list.rows, list.total, apiStats]);

  return (
    <div className="animate-fade-in-up inv-page">
      <PageHeader title="Goods Received Notes" style={{ position: 'sticky', top: 64, zIndex: 10 }}>
        <PermissionGuard module="inventory" operation="add">
          <ActionButton action="create" text="New Fabric GRN" onClick={() => navigate('/inventory/grn/fabric/new')} />
          <ActionButton action="create" text="New Accessories GRN" onClick={() => navigate('/inventory/grn/accessories/new')} />
        </PermissionGuard>
      </PageHeader>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12}>
          <StatCard title="Total GRNs" value={stats.total} color="var(--primary-color)" icon={<InboxOutlined />} />
        </Col>
        <Col xs={24} sm={12}>
          <StatCard title="Total Value" value={stats.totalAmount} prefix="₹" color="var(--success-color)" icon={<DollarOutlined />} />
        </Col>
      </Row>

      <Card>
        <Space wrap style={{ marginBottom: 16 }}>
          <Input placeholder="Search GRN..." prefix={<SearchOutlined />} style={{ width: 250 }} value={list.searchText} onChange={(e) => list.setSearchText(e.target.value)} allowClear />
          <Select placeholder="Type" style={{ width: 150 }} allowClear options={TYPE_OPTIONS} value={list.filters.type} onChange={list.setFilter('type')} />
          <Select placeholder="Status" style={{ width: 160 }} allowClear options={STATUS_OPTIONS} value={list.filters.status} onChange={list.setFilter('status')} />
          <RangePicker style={{ width: 280 }} value={list.filters.dateRange} onChange={list.setFilter('dateRange')} />
        </Space>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          onChange={list.onTableChange}
          scroll={{ x: 1400 }}
          pagination={getTablePagination({ ...list.pagination, total: list.total }, 'GRNs')}
          locale={{ emptyText: <EmptyState title="No GRNs found" description="Create a new GRN to get started" /> }}
        />
      </Card>

      <GRNViewModal
        open={viewDrawer.open}
        onClose={() => setViewDrawer((prev) => ({ ...prev, open: false }))}
        grn={viewDrawer.grn}
        onUpdated={() => loadData()}
      />

      <CancelGRNModal
        open={cancelModal.open}
        record={cancelModal.record}
        onClose={() => setCancelModal({ open: false, record: null })}
        onCancelled={loadData}
      />
    </div>
  );
};

export default GRNList;
