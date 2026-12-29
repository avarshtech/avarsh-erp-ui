import { Tag, Typography } from 'antd';
import { formatNumber } from '../../../utils/formatters';
import dayjs from 'dayjs';

const { Text } = Typography;

const SUB_CATEGORY_COLORS = {
  Knit: 'blue',
  Woven: 'geekblue',
  Denim: 'purple',
  Lining: 'cyan',
};


const getAgeColor = (days) => {
  if (days == null) return 'var(--text-secondary)';
  if (days <= 90) return 'var(--success-color)';
  if (days <= 180) return 'var(--warning-color)';
  return 'var(--error-color)';
};

const ageDays = (grnDate) => (grnDate ? dayjs().diff(dayjs(grnDate), 'day') : null);

const getFabricStockColumns = () => [
  {
    // Wide enough for a full variant code on one line — "KNI-SIN-002-1109-100C-180"
    // is 25 characters, and a wrapped code is unreadable at a glance in a register.
    // ellipsis rather than wrap for the rare code that still overruns.
    title: 'Item Code',
    dataIndex: 'itemCode',
    key: 'itemCode',
    fixed: 'left',
    width: 260,
    align: 'center',
    ellipsis: true,
    // A lot with no variant shows its item code, not a dash (UI audit U223)
    render: (code, r) => r.variantCode || code || '—',
  },
  {
    title: 'Fabric Description',
    dataIndex: 'fabricDescription',
    key: 'fabricDescription',
    width: 240,
    align: 'center',
    ellipsis: true,
  },
  {
    title: 'Sub Category',
    dataIndex: 'subCategory',
    key: 'subCategory',
    width: 140,
    align: 'center',
    render: (sc) => sc ? <Tag color={SUB_CATEGORY_COLORS[sc] || 'default'}>{sc}</Tag> : '-',
  },
  {
    title: 'Composition',
    dataIndex: 'composition',
    key: 'composition',
    width: 170,
    align: 'center',
    ellipsis: true,
    render: (text) => text || '-',
  },
  {
    title: 'Colour',
    dataIndex: 'color',
    key: 'color',
    width: 120,
    align: 'center',
    ellipsis: true,
    render: (text) => text || '-',
  },
  {
    title: 'Style',
    dataIndex: 'style',
    key: 'style',
    width: 140,
    align: 'center',
    render: (text) => <span style={{ fontWeight: 600, color: 'var(--primary-color)' }}>{text || '-'}</span>,
  },
  {
    title: 'Order No',
    dataIndex: 'orderRef',
    key: 'orderRef',
    width: 150,
    align: 'center',
    render: (text) => text || '-',
  },
  {
    title: 'Supplier',
    dataIndex: 'supplier',
    key: 'supplier',
    width: 180,
    align: 'center',
    ellipsis: true,
  },
  {
    title: 'Source',
    dataIndex: 'sourceType',
    key: 'sourceType',
    width: 100,
    align: 'center',
    render: (src) => src === 'OPENING_BALANCE'
      ? <Tag color="geekblue">Opening</Tag>
      : <Tag>GRN</Tag>,
  },
  {
    title: 'GRN # / Batch',
    dataIndex: 'grnNumber',
    key: 'grnNumber',
    width: 160,
    align: 'center',
    render: (text, r) => (
      <span style={{
        fontWeight: 600,
        color: r?.sourceType === 'OPENING_BALANCE' ? 'var(--info-color, #1677ff)' : 'var(--primary-color)',
      }}>{text}</span>
    ),
  },
  {
    title: 'Qty',
    key: 'qty',
    width: 140,
    align: 'center',
    sorter: (a, b) => (a.totalQty || 0) - (b.totalQty || 0),
    render: (_, r) => (
      <span style={{ fontWeight: 600 }}>
        {formatNumber(r.totalQty, 2)} <Text type="secondary" style={{ fontSize: 12 }}>{r.uom || 'kg'}</Text>
      </span>
    ),
  },
  {
    title: 'Age',
    key: 'age',
    width: 110,
    align: 'center',
    sorter: (a, b) => (ageDays(a.grnDate) ?? 0) - (ageDays(b.grnDate) ?? 0),
    render: (_, r) => {
      const d = ageDays(r.grnDate);
      return (
        <span style={{ fontWeight: 600, color: getAgeColor(d) }}>
          {d != null ? `${d} days` : '-'}
        </span>
      );
    },
  },
];

export default getFabricStockColumns;
