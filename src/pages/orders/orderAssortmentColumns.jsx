import { Space, Tag, Typography } from 'antd';
import { formatMoney } from '../../utils/formatters';

const { Text } = Typography;

// A colour's own cells span every buyer PO row it has
const spanColourRows = (record) => ({ rowSpan: record._rowSpan, style: { verticalAlign: 'middle' } });

/**
 * The assortment summary's columns (a row per colour and buyer PO), shared by the order form and the order
 * view. Each screen builds them once per currency, so typing elsewhere on the screen does not rebuild them.
 * `currSymbol` prefixes the prices; `valueWidth` is the Total Value column's width on that screen.
 */
const orderAssortmentColumns = (currSymbol, valueWidth) => [
  {
    title: 'Color',
    dataIndex: 'colorName',
    key: 'colorName',
    width: 180,
    align: 'center',
    onCell: spanColourRows,
    render: (v) => (
      <Tag color="blue" style={{ fontWeight: 600, margin: 0, fontSize: 12, padding: '2px 10px' }}>
        {v}
      </Tag>
    ),
  },
  {
    title: 'Buyer PO No / Destination',
    key: 'poDestination',
    align: 'center',
    render: (_, record) => (
      <Space size={4}>
        <Text strong style={{ fontSize: 12, fontFamily: 'monospace' }}>{record.buyerPoNo}</Text>
        <Text type="secondary" style={{ fontSize: 11 }}>/</Text>
        <Text style={{ fontSize: 12, color: '#475569' }}>{record.destination}</Text>
      </Space>
    ),
  },
  {
    title: 'Total Qty',
    dataIndex: 'totalQty',
    key: 'totalQty',
    width: 100,
    align: 'center',
    onCell: spanColourRows,
    render: (v) => <Text strong style={{ fontSize: 13 }}>{v.toLocaleString('en-IN')}</Text>,
  },
  {
    title: 'Avg Price',
    dataIndex: 'avgPrice',
    key: 'avgPrice',
    width: 110,
    align: 'center',
    onCell: spanColourRows,
    render: (v) => (
      <Text style={{ fontSize: 12 }}>{`${currSymbol} ${v.toFixed(2)}`}</Text>
    ),
  },
  {
    title: 'Total Value',
    dataIndex: 'totalValue',
    key: 'totalValue',
    width: valueWidth,
    align: 'center',
    onCell: spanColourRows,
    render: (v) => (
      <Text strong style={{ color: 'var(--success-color, #10b981)', fontSize: 13 }}>
        {`${currSymbol} ${formatMoney(v)}`}
      </Text>
    ),
  },
];

export default orderAssortmentColumns;
