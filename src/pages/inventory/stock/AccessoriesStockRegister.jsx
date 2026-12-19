import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Table, Card, Space, Input, Select, Row, Col } from 'antd';
import {
  SearchOutlined,
  AppstoreOutlined,
  NumberOutlined,
  DollarCircleOutlined,
} from '@ant-design/icons';
import PageHeader from '../../../components/PageHeader';
import StatCard from '../../../components/StatCard';
import EmptyState from '../../../components/EmptyState';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import { getAccessoriesStock } from '../../../services/inventory/inventoryService';
import { formatNumber } from '../../../utils/formatters';
import getAccessoriesStockColumns from './AccessoriesStockColumns';
import AccessoriesStockViewDrawer from './AccessoriesStockViewDrawer';
import { useBranch } from '../../../context/BranchContext';
import { useBranchColumn } from '../../../components/branch/BranchField';
import useStoreList from '../../costing/sheet/hooks/useStoreList';
import { getAllCategories } from '../../../services/master/masterDataService';
import { isFabricCategory } from '../../../utils/inventoryConstants';
import rowViewColumn from '../rowViewColumn';

const STOCK_FILTERS = { category: undefined };

const AccessoriesStockRegister = ({ embedded = false }) => {
  // Stock is per branch: the register follows the header switcher (X-Branch-Id)
  const { activeBranchId } = useBranch();
  const branchColumn = useBranchColumn();

  const [apiStats, setApiStats] = useState(null);
  const [drawer, setDrawer] = useState({ open: false, record: null });

  // Paged and searched on the server: the register used to show the first 25 items only, paged in the
  // browser (U221). Stats come with each answer; only the latest request's are kept. The working branch
  // is sent as well as the X-Branch-Id header, so a branch switch reloads the list.
  const latestStats = useRef(0);
  const fetchPage = useCallback(async ({ page, size, search, category }) => {
    const mine = ++latestStats.current;
    const res = await getAccessoriesStock({ page: page - 1, size, search, category: category || undefined, branchId: activeBranchId ?? undefined });
    if (mine === latestStats.current) setApiStats(res.stats || null);
    return res;
  }, [activeBranchId]);
  const list = useServerList(fetchPage, STOCK_FILTERS, 'Failed to load accessories stock', { pageSize: 25 });
  const { goToFirstPage } = list;
  const lastBranch = useRef(activeBranchId);
  useEffect(() => {
    if (lastBranch.current === activeBranchId) return;
    lastBranch.current = activeBranchId;
    goToFirstPage();
  }, [activeBranchId, goToFirstPage]);

  const columns = useMemo(() => [
    ...branchColumn,
    ...getAccessoriesStockColumns(),
    rowViewColumn((record) => setDrawer({ open: true, record }), (r) => r.variantCode || r.itemCode),
  ], [branchColumn]);

  // A stock row keeps its item's category name (GRN and opening stock alike), so the filter offers the
  // non-fabric categories of the item master; a fixed list of seven names matched few of them (U240).
  const [categories] = useStoreList('categories', getAllCategories);
  const categoryOptions = useMemo(() => [...new Set(categories
    .map((c) => c.name)
    .filter((name) => name && !isFabricCategory(name)))]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ label: name, value: name })), [categories]);

  // Stats sourced from the paginated response. See
  // AccessoriesStockService.search() for the server-side computation.
  const stats = apiStats || { totalItems: 0, totalQuantity: 0, totalValue: 0 };

  const content = (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <StatCard title="Total Items" value={stats.totalItems} color="var(--primary-color)" icon={<AppstoreOutlined />} />
        </Col>
        <Col xs={24} sm={8}>
          <StatCard title="Total Quantity" value={formatNumber(stats.totalQuantity)} color="var(--success-color)" icon={<NumberOutlined />} />
        </Col>
        <Col xs={24} sm={8}>
          <StatCard title="Total Value (₹)" value={formatNumber(stats.totalValue, 0)} color="var(--warning-color)" icon={<DollarCircleOutlined />} />
        </Col>
      </Row>

      <Card>
        <Space wrap style={{ marginBottom: 16 }}>
          <Input
            name="accessories-stock-search"
            aria-label="Search accessories stock"
            placeholder="Item / variant code, description, GRN or batch no., style, order, supplier"
            title="Searches item and variant code, description, GRN or opening batch number, style, order no. and supplier"
            prefix={<SearchOutlined />}
            style={{ width: 420 }}
            value={list.searchText}
            onChange={(e) => list.setSearchText(e.target.value)}
            allowClear
          />
          <Select aria-label="Category" placeholder="Category" style={{ width: 160 }} allowClear options={categoryOptions} value={list.filters.category} onChange={list.setFilter('category')} />
        </Space>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          onChange={list.onTableChange}
          scroll={{ x: 1460 }}
          pagination={getTablePagination({ ...list.pagination, total: list.total }, 'items')}
          onRow={(record) => ({
            onClick: () => setDrawer({ open: true, record }),
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <EmptyState title="No accessories stock found" description="Stock will appear here once GRNs are confirmed" /> }}
        />
      </Card>

      <AccessoriesStockViewDrawer
        open={drawer.open}
        record={drawer.record}
        onClose={() => setDrawer({ open: false, record: null })}
      />
    </>
  );

  if (embedded) return content;

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Accessories Stock Register" />
      {content}
    </div>
  );
};

export default AccessoriesStockRegister;
