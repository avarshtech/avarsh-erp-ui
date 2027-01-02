import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Table, Card, Space, Input, Select, Row, Col } from 'antd';
import {
  SearchOutlined,
  AppstoreOutlined,
  TagsOutlined,
  DollarCircleOutlined,
} from '@ant-design/icons';
import PageHeader from '../../../components/PageHeader';
import StatCard from '../../../components/StatCard';
import EmptyState from '../../../components/EmptyState';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import useStoreList from '../../costing/sheet/hooks/useStoreList';
import { getAllCategories, getAllSubCategories } from '../../../services/master/masterDataService';
import { isFabricCategory } from '../../../utils/inventoryConstants';
import { getFabricStock } from '../../../services/inventory/inventoryService';
import { formatNumber } from '../../../utils/formatters';
import getFabricStockColumns from './FabricStockColumns';
import FabricStockViewDrawer from './FabricStockViewDrawer';
import { useBranch } from '../../../context/BranchContext';
import { useBranchColumn } from '../../../components/branch/BranchField';
import rowViewColumn from '../rowViewColumn';

const STOCK_FILTERS = { subCategory: undefined };

const FabricStockRegister = ({ embedded = false }) => {
  // Stock is per branch: the register follows the header switcher (X-Branch-Id)
  const { activeBranchId } = useBranch();
  const branchColumn = useBranchColumn();

  const [apiStats, setApiStats] = useState(null);
  const [drawer, setDrawer] = useState({ open: false, record: null });

  // Paged and searched on the server: the register used to show the first 25 items only, paged in the
  // browser (U221). Stats come with each answer; only the latest request's are kept. The working branch
  // is sent as well as the X-Branch-Id header, so a branch switch reloads the list.
  const latestStats = useRef(0);
  const fetchPage = useCallback(async ({ page, size, search, subCategory }) => {
    const mine = ++latestStats.current;
    const res = await getFabricStock({ page: page - 1, size, search, subCategory: subCategory || undefined, branchId: activeBranchId ?? undefined });
    if (mine === latestStats.current) setApiStats(res.stats || null);
    return res;
  }, [activeBranchId]);
  const list = useServerList(fetchPage, STOCK_FILTERS, 'Failed to load fabric stock', { pageSize: 25 });
  const { goToFirstPage } = list;
  const lastBranch = useRef(activeBranchId);
  useEffect(() => {
    if (lastBranch.current === activeBranchId) return;
    lastBranch.current = activeBranchId;
    goToFirstPage();
  }, [activeBranchId, goToFirstPage]);

  const columns = useMemo(() => [
    ...branchColumn,
    ...getFabricStockColumns(),
    rowViewColumn((record) => setDrawer({ open: true, record }), (r) => r.variantCode || r.itemCode),
  ], [branchColumn]);

  // Every fabric sub-category in the master, not only those among the rows on screen
  const [categories] = useStoreList('categories', getAllCategories);
  const [subCategories] = useStoreList('subCategories', getAllSubCategories);
  const subCategoryOptions = useMemo(() => {
    const fabricIds = new Set(categories.filter((c) => isFabricCategory(c.name)).map((c) => c.id));
    const names = new Set(subCategories.filter((s) => fabricIds.has(s.categoryId)).map((s) => s.name).filter(Boolean));
    return Array.from(names).sort().map((name) => ({ label: name, value: name }));
  }, [categories, subCategories]);

  // Stats come from the server-side paginated response (apiStats). Fallback to
  // zeros when the stats block is missing — UI still renders the cards cleanly.
  const stats = apiStats || { totalItems: 0, subCategoryCount: 0, subCategoryValue: 0 };

  const content = (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <StatCard title="Total Fabric Items" value={stats.totalItems} color="var(--primary-color)" icon={<AppstoreOutlined />} />
        </Col>
        <Col xs={24} sm={8}>
          <StatCard title="Sub Category Count" value={stats.subCategoryCount} color="var(--success-color)" icon={<TagsOutlined />} />
        </Col>
        <Col xs={24} sm={8}>
          <StatCard title="Sub Category Value (₹)" value={formatNumber(stats.subCategoryValue, 0)} color="var(--warning-color)" icon={<DollarCircleOutlined />} />
        </Col>
      </Row>

      <Card>
        <Space wrap style={{ marginBottom: 16 }}>
          <Input
            name="fabric-stock-search"
            aria-label="Search fabric stock"
            placeholder="Item / variant code, description, GRN or batch no., style, order, supplier"
            title="Searches item and variant code, description, GRN or opening batch number, style, order no. and supplier"
            prefix={<SearchOutlined />}
            style={{ width: 420 }}
            value={list.searchText}
            onChange={(e) => list.setSearchText(e.target.value)}
            allowClear
          />
          <Select
            aria-label="Sub category"
            placeholder="Sub Category"
            style={{ width: 180 }}
            allowClear
            options={subCategoryOptions}
            value={list.filters.subCategory}
            onChange={list.setFilter('subCategory')}
          />
        </Space>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          onChange={list.onTableChange}
          scroll={{ x: 1710 }}
          pagination={getTablePagination({ ...list.pagination, total: list.total }, 'items')}
          onRow={(record) => ({
            onClick: () => setDrawer({ open: true, record }),
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <EmptyState title="No fabric stock found" description="Stock will appear here once GRNs are confirmed" /> }}
        />
      </Card>

      <FabricStockViewDrawer
        open={drawer.open}
        record={drawer.record}
        onClose={() => setDrawer({ open: false, record: null })}
      />
    </>
  );

  if (embedded) return content;

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Fabric Stock Register" />
      {content}
    </div>
  );
};

export default FabricStockRegister;
