import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Col, Input, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { ReloadOutlined, TableOutlined } from '@ant-design/icons';
import PageHeader from '../../components/PageHeader';
import { executeReport, getReportDefinitions } from '../../services/core/reportService';
import { formatCount, formatInr } from '../../utils/formatters';
import OrderPnlStatement from './components/OrderPnlStatement';
import { ORDER_PNL_CODE, isProvisional, statementOf, totalsOf } from './orderPnl';
import { reportFailureText } from './reportErrors';

const { Text } = Typography;

const pct = (value) => (value == null ? '—' : `${Number(value).toFixed(1)}%`);

/**
 * The CEO's view of the Order Profit & Loss report: for every order, what it earned, what it cost and what was
 * made on it, in rupees excluding GST — the orders on screen totalled, each order's statement one click away.
 * The same report opens as a table (filter, sort, export) from "Open as report".
 */
export default function OrderPnlPage() {
  const [definitionId, setDefinitionId] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [buyer, setBuyer] = useState(null);
  const [view, setView] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const definitions = await getReportDefinitions();
      const list = Array.isArray(definitions) ? definitions : definitions?.content || [];
      const definition = list.find((d) => d.reportCode === ORDER_PNL_CODE);
      if (!definition) throw new Error('The Order Profit & Loss report is not set up on this server yet.');
      setDefinitionId(definition.id);
      // Silent: the page shows a failure inline, and a failed run's own text is the database's, SQL included.
      const result = await executeReport(
        { reportDefId: definition.id, page: 0, size: 1000, sortColumn: 'order_no', sortDirection: 'DESC' },
        { silent: true },
      );
      setRows(result?.rows || []);
    } catch (e) {
      setError(reportFailureText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const buyers = useMemo(() => [...new Set(rows.map((r) => r.buyer_name).filter(Boolean))].sort(), [rows]);
  const shown = useMemo(() => rows.filter((r) => {
    const text = search.trim().toLowerCase();
    if (text && !`${r.order_no} ${r.style_no} ${r.buyer_name}`.toLowerCase().includes(text)) return false;
    if (buyer && r.buyer_name !== buyer) return false;
    if (view === 'invoiced' && isProvisional(r)) return false;
    if (view === 'loss' && statementOf(r).profit >= 0) return false;
    return true;
  }), [rows, search, buyer, view]);
  const totals = useMemo(() => totalsOf(shown), [shown]);

  const columns = [
    { title: 'Order', dataIndex: 'order_no', key: 'order_no', fixed: 'left', width: 140 },
    { title: 'Buyer', dataIndex: 'buyer_name', key: 'buyer_name', ellipsis: true },
    { title: 'Style', dataIndex: 'style_no', key: 'style_no', width: 120 },
    { title: 'Status', dataIndex: 'order_status', key: 'order_status', width: 120, render: (s) => <Tag>{s}</Tag> },
    { title: 'Pieces', dataIndex: 'order_qty', key: 'order_qty', align: 'right', width: 90, render: formatCount },
    {
      title: 'Revenue', dataIndex: 'revenue_inr', key: 'revenue_inr', align: 'right', width: 150,
      render: (value, r) => <Space size={4}>{formatInr(value)}{isProvisional(r) && <Tag color="gold">est.</Tag>}</Space>,
    },
    { title: 'Total cost', dataIndex: 'total_cost', key: 'total_cost', align: 'right', width: 140, render: formatInr },
    {
      title: 'Profit / Loss', dataIndex: 'profit_inr', key: 'profit_inr', align: 'right', width: 150,
      sorter: (a, b) => Number(a.profit_inr) - Number(b.profit_inr),
      render: (value) => <Text strong type={Number(value) < 0 ? 'danger' : 'success'}>{formatInr(value)}</Text>,
    },
    {
      title: 'Margin', dataIndex: 'margin_pct', key: 'margin_pct', align: 'right', width: 100,
      sorter: (a, b) => Number(a.margin_pct) - Number(b.margin_pct), render: pct,
    },
    { title: 'Plan', dataIndex: 'planned_margin_pct', key: 'planned_margin_pct', align: 'right', width: 80, render: pct },
  ];

  return (
    <div className="animate-fade-in-up">
      <PageHeader
        title="Order Profit & Loss"
        subtitle="What each order earned, what it cost and what was made on it — in rupees, excluding GST"
        extra={(
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>Refresh</Button>
            {definitionId && (
              <Link to={`/reports/builder/${definitionId}`}><Button icon={<TableOutlined />}>Open as report</Button></Link>
            )}
          </Space>
        )}
      />

      {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} title={error} />}

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}><Card><Statistic title="Revenue" value={formatInr(totals.revenue)} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="Total cost" value={formatInr(totals.cost)} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title={totals.profit < 0 ? 'Loss' : 'Profit'} value={formatInr(totals.profit)} styles={{ content: { color: totals.profit < 0 ? 'var(--error-color, #cf1322)' : 'var(--success-color, #3f8600)' } }} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title={`Margin · ${totals.orders} orders, ${totals.lossMaking} at a loss`} value={pct(totals.margin)} /></Card></Col>
      </Row>

      <Card>
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search allowClear placeholder="Order, style or buyer" style={{ width: 260 }} onChange={(e) => setSearch(e.target.value)} />
          <Select allowClear placeholder="All buyers" style={{ width: 220 }} value={buyer} onChange={setBuyer}
            options={buyers.map((b) => ({ value: b, label: b }))} />
          <Select style={{ width: 200 }} value={view} onChange={setView} options={[
            { value: 'all', label: 'All orders' },
            { value: 'invoiced', label: 'Invoiced orders only' },
            { value: 'loss', label: 'Loss-making orders' },
          ]} />
        </Space>
        <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          Materials are what was issued to each order at stock cost; making is its approved Cutting PO, Work Order and
          Finishing PO; overheads and agent commission come from its costing. An order marked “est.” is not invoiced yet:
          its revenue is the order value, and costs still to come are not in it.
        </Text>
        <Table
          rowKey="order_no"
          size="middle"
          loading={loading}
          columns={columns}
          dataSource={shown}
          scroll={{ x: 1200 }}
          pagination={{ pageSize: 20, showSizeChanger: true }}
          expandable={{ expandedRowRender: (r) => <OrderPnlStatement row={r} /> }}
        />
      </Card>
    </div>
  );
}
