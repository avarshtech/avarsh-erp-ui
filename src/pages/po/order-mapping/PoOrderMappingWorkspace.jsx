import { useState, useEffect, useCallback, useMemo } from 'react';
import { Drawer, Table, Space, Typography } from 'antd';
import { searchMappablePos, listMappingSuppliers } from '../../../services/po/poOrderMappingService';
import { hasPermission } from '../../../utils/permissions';
import { MAPPING_STATUS_OPTIONS } from '../../../utils/poOrderMappingConstants';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import SearchFilterBar from '../../../components/SearchFilterBar';
import EmptyState from '../../../components/EmptyState';
import PoOrderMappingDrawer from './PoOrderMappingDrawer';
import StockOnlyModal from './StockOnlyModal';
import { buildColumns } from './PoOrderMappingColumns';

const { Text } = Typography;

const INITIAL_FILTERS = { mappingStatus: undefined, supplierId: undefined, dateRange: null };
const DEFAULT_SORT = { field: 'poDate', order: 'descend' };
const NO_ROWS = { content: [], totalElements: 0 };

/**
 * Opened from the Supplier PO list. Lists the General POs a supplier has accepted and
 * how much of each is linked to customer orders. Which item categories count as order
 * material is a server setting, so this screen names none of them. Mapping itself
 * happens in the nested per-PO drawer.
 */
const PoOrderMappingWorkspace = ({ open, onClose }) => {
  const canUpdate = hasPermission('purchase-orders', 'update');

  const [suppliers, setSuppliers] = useState([]);
  const [drawerPo, setDrawerPo] = useState(null);
  const [stockOnlyPo, setStockOnlyPo] = useState(null);

  useEffect(() => { if (open) listMappingSuppliers().then(setSuppliers).catch(() => {}); }, [open]);

  // The shared list hook pages, sorts and filters as one state, so a page change is one request
  // (U125: a sort object re-created on every page change re-ran the page-1 load, which won).
  // Nothing is asked for while the drawer is closed; opening it loads the list.
  const fetchPage = useCallback(async ({ page, size, sort, direction, search, mappingStatus, supplierId, dateRange }) => (open
    ? searchMappablePos({
      page: page - 1, size, sort, direction, search,
      mappingStatus,
      supplierId,
      poDateStart: dateRange?.[0]?.format('YYYY-MM-DD'),
      poDateEnd: dateRange?.[1]?.format('YYYY-MM-DD'),
    })
    : NO_ROWS), [open]);
  const list = useServerList(fetchPage, INITIAL_FILTERS, 'Could not load the General POs to map', { defaultSort: DEFAULT_SORT });
  const { filters, setFilter, load: refresh } = list;

  const columns = useMemo(() => buildColumns({
    onOpen: (r) => setDrawerPo(r),
    onStockOnly: (r) => setStockOnlyPo(r),
    canUpdate,
  }), [canUpdate]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="94%"
      title={(
        <Space orientation="vertical" size={0}>
          <span>Order Mapping</span>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
            General POs the supplier has accepted. Record which customer orders each one ended up serving.
          </Text>
        </Space>
      )}
    >
      <SearchFilterBar
        searchText={list.searchText}
        onSearchChange={(e) => list.setSearchText(e.target.value)}
        searchPlaceholder="Search PO, supplier, item or order..."
        onRefresh={refresh}
        filters={[
          { type: 'select', span: { xs: 12, sm: 8, md: 5, lg: 4 }, props: { placeholder: 'Mapping status', value: filters.mappingStatus, onChange: setFilter('mappingStatus'), options: MAPPING_STATUS_OPTIONS } },
          { type: 'select', span: { xs: 12, sm: 8, md: 5, lg: 4 }, props: { placeholder: 'Supplier', value: filters.supplierId, onChange: setFilter('supplierId'), options: suppliers.map((s) => ({ value: s.id, label: s.name })) } },
          { type: 'rangePicker', span: { xs: 24, sm: 12, md: 6, lg: 5 }, props: { placeholder: ['PO Date From', 'PO Date To'], value: filters.dateRange, onChange: setFilter('dateRange') } },
        ]}
        style={{ marginBottom: 16 }}
      />

      <Table
        columns={columns}
        dataSource={list.rows}
        loading={list.loading}
        rowKey="id"
        scroll={{ x: 1400 }}
        onChange={list.onTableChange}
        pagination={getTablePagination({ ...list.pagination, total: list.total }, 'general PO')}
        locale={{ emptyText: <EmptyState title="No General PO to map" description="Only General POs the supplier has accepted, carrying at least one line of order material, appear here." /> }}
      />

      <PoOrderMappingDrawer open={Boolean(drawerPo)} poId={drawerPo?.id} summary={drawerPo} canEdit={canUpdate} onClose={() => setDrawerPo(null)} onChanged={refresh} />
      <StockOnlyModal open={Boolean(stockOnlyPo)} po={stockOnlyPo} onClose={() => setStockOnlyPo(null)} onSaved={() => { setStockOnlyPo(null); refresh(); }} />
    </Drawer>
  );
};

export default PoOrderMappingWorkspace;
