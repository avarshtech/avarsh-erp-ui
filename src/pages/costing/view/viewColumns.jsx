import { Tag, Typography } from 'antd';
import { formatCurrency } from '../../../utils/costingConstants';
import { getCurrencySymbol } from '../../../utils/orderConstants';

const { Text } = Typography;

const renderSizes = (v) => {
  if (!v) return '-';
  const arr = v.split(',').map((s) => s.trim()).filter(Boolean);
  if (arr.length <= 1) return v;
  return <span>{arr[0]} <Tag style={{ marginLeft: 2 }}>+{arr.length - 1}</Tag></span>;
};

// Unit `consumption` is expressed in — the item's secondary UOM. Prefer the symbol
// ("GMS") over uomName, which renders as the full word ("KILOGRAMS") and previously made
// the view disagree with the form.
const consumptionUomOf = (record) =>
  String(record.uomSymbol || record.uom || record.uomName || '').toUpperCase();

/** Rate plus the purchase unit it is quoted per: "₹ 600.00 / kg". */
const rateWithUom = (value, record, currency) => {
  const rateUom = record.primaryUomSymbol || record.primaryUom || '';
  const amount = formatCurrency(value, currency);
  return rateUom ? `${amount} / ${rateUom}` : amount;
};

/**
 * The columns of the cost sheet view's row tables, for a sheet in `currency`. Built once
 * per currency (CostingView memoises them) rather than on every render. B.2 import fabric uses
 * the fabric columns priced in USD.
 */
export const costingViewColumns = (currency) => {
  const fabricColumnsIn = (rowCurrency) => [
    { title: 'S.No', width: 50, align: 'center', render: (_, __, i) => i + 1 },
    { title: 'Sizes', dataIndex: 'sizes', width: 160, align: 'center', render: renderSizes },
    { title: 'Fabric Name', dataIndex: 'fabricType', width: 240, align: 'center' },
    { title: 'Classification', dataIndex: 'classification', width: 120, align: 'center' },
    { title: 'Description', dataIndex: 'description', align: 'center' },
    { title: 'Consumption', dataIndex: 'consumption', width: 130, align: 'center', render: (v, record) => v != null ? `${v.toFixed(4)} ${consumptionUomOf(record)}`.trim() : '-' },
    // The rate is quoted per PURCHASE unit while consumption is in the secondary unit, so
    // spell the unit out — an unlabelled ₹600 beside 59.33 GMS reads as an error otherwise.
    { title: `Price (${getCurrencySymbol(rowCurrency)})`, dataIndex: 'fabricPrice', width: 130, align: 'center', render: (v, record) => rateWithUom(v, record, rowCurrency) },
    { title: 'Width (Std)', dataIndex: 'fabricWidthStd', width: 100, align: 'center' },
    { title: 'Width (Vendor)', dataIndex: 'fabricWidthVendor', width: 110, align: 'center' },
    { title: 'Supplier', dataIndex: 'vendorName', width: 150, align: 'center', ellipsis: true },
    { title: 'Allowance %', dataIndex: 'allowancePct', width: 100, align: 'center', render: (v) => `${v || 0}%` },
    { title: 'Wastage %', dataIndex: 'wastagePct', width: 100, align: 'center', render: (v) => `${v || 0}%` },
    { title: 'Net Cost', dataIndex: 'netCost', width: 120, align: 'center', render: (v) => <Text strong style={{ color: 'var(--success-color)' }}>{formatCurrency(v, rowCurrency)}</Text> },
  ];
  const fabricColumns = fabricColumnsIn(currency);
  const importFabricColumns = fabricColumnsIn('USD');

  const localTrimColumns = [
    { title: 'S.No', width: 50, align: 'center', render: (_, __, i) => i + 1 },
    { title: 'Sizes', dataIndex: 'sizes', width: 160, align: 'center', render: renderSizes },
    { title: 'Item', dataIndex: 'item', align: 'center' },
    { title: 'Code', dataIndex: 'code', width: 130, align: 'center' },
    { title: 'Size', dataIndex: 'size', width: 90, align: 'center' },
    { title: 'Consumption', dataIndex: 'consumption', width: 130, align: 'center', render: (v, record) => v != null ? `${v} ${consumptionUomOf(record)}`.trim() : '-' },
    { title: `Cost (${getCurrencySymbol(currency)})`, dataIndex: 'cost', width: 130, align: 'center', render: (v, record) => rateWithUom(v, record, currency) },
    { title: `Price (${getCurrencySymbol(currency)})`, dataIndex: 'price', width: 120, align: 'center', render: (v) => <Text strong>{formatCurrency(v, currency)}</Text> },
  ];

  const importedTrimColumns = [
    { title: 'S.No', width: 50, align: 'center', render: (_, __, i) => i + 1 },
    { title: 'Sizes', dataIndex: 'sizes', width: 160, align: 'center', render: renderSizes },
    { title: 'Item', dataIndex: 'item', align: 'center' },
    { title: 'Code', dataIndex: 'code', width: 130, align: 'center' },
    { title: 'Size', dataIndex: 'size', width: 90, align: 'center' },
    { title: 'Consumption', dataIndex: 'consumption', width: 130, align: 'center', render: (v, record) => v != null ? `${v} ${consumptionUomOf(record)}`.trim() : '-' },
    { title: 'Cost ($ USD)', dataIndex: 'costUsd', width: 130, align: 'center', render: (v, record) => rateWithUom(v, record, 'USD') },
    { title: 'Price ($ USD)', dataIndex: 'priceUsd', width: 120, align: 'center', render: (v) => <Text strong>{formatCurrency(v, 'USD')}</Text> },
  ];

  const mfgColumns = [
    { title: 'S.No', width: 50, align: 'center', render: (_, __, i) => i + 1 },
    { title: 'Sizes', dataIndex: 'sizes', width: 160, align: 'center', render: renderSizes },
    { title: 'Process', dataIndex: 'process', width: 200, align: 'center' },
    { title: 'Vendor', dataIndex: 'vendorName', width: 160, align: 'center', ellipsis: true },
    { title: `Cost (${getCurrencySymbol(currency)})`, dataIndex: 'cost', width: 130, align: 'center', render: (v) => formatCurrency(v, currency) },
    { title: 'Comments', dataIndex: 'comments', align: 'center' },
  ];

  const overheadColumns = [
    { title: 'S.No', width: 50, align: 'center', render: (_, __, i) => i + 1 },
    { title: 'Sizes', dataIndex: 'sizes', width: 160, align: 'center', render: renderSizes },
    { title: 'Description', dataIndex: 'description', width: 200, align: 'center' },
    { title: `Cost (${getCurrencySymbol(currency)})`, dataIndex: 'cost', width: 130, align: 'center', render: (v) => formatCurrency(v, currency) },
    { title: 'Comments', dataIndex: 'comments', align: 'center' },
  ];

  return { fabricColumns, importFabricColumns, localTrimColumns, importedTrimColumns, mfgColumns, overheadColumns };
};
