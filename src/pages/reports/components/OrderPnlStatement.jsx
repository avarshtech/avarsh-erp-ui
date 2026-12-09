import { Col, Descriptions, Row, Table, Tag, Typography } from 'antd';
import { formatCount, formatInr } from '../../../utils/formatters';
import { statementOf } from '../orderPnl';

const { Text } = Typography;

const pct = (value) => (value == null ? '—' : `${Number(value).toFixed(1)}%`);
const signed = (value) => <Text type={value < 0 ? 'danger' : 'success'} strong>{formatInr(value)}</Text>;

/**
 * One order's profit and loss as a statement: revenue, every cost head with its share of revenue,
 * total cost, profit or loss, the margin against the costing's plan and the per-piece figures.
 */
export default function OrderPnlStatement({ row }) {
  const s = statementOf(row);
  const lines = [
    { key: 'revenue', label: <Text strong>Revenue</Text>, amount: s.revenue, share: 100, kind: 'revenue' },
    ...s.lines.map((l) => ({ ...l, label: `${l.group} · ${l.label}` })),
    { key: 'total', label: <Text strong>Total cost</Text>, amount: s.totalCost, share: s.revenue > 0 ? (s.totalCost * 100) / s.revenue : null, kind: 'total' },
    { key: 'profit', label: <Text strong>{s.profit < 0 ? 'Loss' : 'Profit'}</Text>, amount: s.profit, share: s.margin, kind: 'profit' },
  ];
  const columns = [
    { title: '', dataIndex: 'label', key: 'label' },
    {
      title: 'Amount (INR)', dataIndex: 'amount', key: 'amount', align: 'right', width: 180,
      render: (value, line) => (line.kind === 'profit' ? signed(value) : formatInr(value)),
    },
    { title: '% of revenue', dataIndex: 'share', key: 'share', align: 'right', width: 130, render: pct },
  ];
  const variance = s.margin != null && s.plannedMargin != null ? s.margin - s.plannedMargin : null;

  return (
    <Row gutter={24}>
      <Col xs={24} lg={14}>
        <Table size="small" pagination={false} rowKey="key" columns={columns} dataSource={lines} />
      </Col>
      <Col xs={24} lg={10}>
        <Descriptions size="small" column={1} bordered items={[
          {
            key: 'basis', label: 'Revenue basis',
            children: row.revenue_basis === 'Invoiced'
              ? <Tag color="green">Invoiced</Tag>
              : <Tag color="gold">Order value — not invoiced yet</Tag>,
          },
          { key: 'qty', label: 'Order qty / invoiced qty', children: `${formatCount(row.order_qty)} / ${formatCount(row.invoiced_qty)}` },
          { key: 'margin', label: 'Margin', children: pct(s.margin) },
          { key: 'plan', label: 'Planned margin (costing)', children: pct(s.plannedMargin) },
          {
            key: 'variance', label: 'Against plan',
            children: variance == null ? '—'
              : <Text type={variance < 0 ? 'danger' : 'success'}>{`${variance >= 0 ? '+' : ''}${variance.toFixed(1)} pts`}</Text>,
          },
          { key: 'cpp', label: 'Cost per piece', children: formatInr(row.cost_per_piece) },
          { key: 'ppp', label: 'Profit per piece', children: signed(Number(row.profit_per_piece || 0)) },
        ]} />
      </Col>
    </Row>
  );
}
