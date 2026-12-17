import { Button, Typography } from 'antd';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import ColorDot from '../../../components/ColorDot';
import { AllowCell, LineTotalCell, ProcessCell, QtyCell, ReasonCell, RemoveButton, SeqInput } from './CprGridInputs';
import { formatCount } from '../../../utils/formatters';

const { Text } = Typography;

const span = (row, full, refSpan) => {
  if (row.type === 'group') return { colSpan: full };
  if (row.type === 'ref') return { colSpan: refSpan };
  return {};
};
const hideOn = (...types) => (row) => (types.includes(row.type) ? { colSpan: 0 } : {});

export const buildGridColumns = ({ order, editable, orderAllowancePct, handlers, collapsed, focusNext }) => {
  const sizes = order.sizes;
  const fullSpan = 7 + sizes.length;

  return [
    {
      title: 'Panel', key: 'panel', width: 150, fixed: 'left',
      onCell: (row) => span(row, fullSpan, 4),
      render: (_, row) => {
        if (row.type === 'group') {
          const open = !collapsed.has(row.gk);
          return (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Button type="text" size="small" icon={open ? <DownOutlined /> : <RightOutlined />} aria-label={open ? 'Collapse group' : 'Expand group'} onClick={() => handlers.toggleGroup(row.gk)} />
              <strong>{row.fabricName}</strong><Text type="secondary">{row.fabricCode}</Text>
              <ColorDot hex={row.color.hex} name={row.color.name} /><strong>{row.color.name}</strong>
              <Text type="secondary">Order {formatCount(row.orderQty)} · incl. allowance {formatCount(row.orderQtyAllow)} · {row.lineCount} line(s)</Text>
            </span>
          );
        }
        if (row.type === 'ref') return <Text type="secondary" style={{ fontSize: 12 }}>Order qty per size</Text>;
        return row.panelName;
      },
    },
    {
      title: 'Process', key: 'process', width: 170, fixed: 'left', onCell: hideOn('group', 'ref'),
      render: (_, row) => (row.type !== 'line' ? null : <ProcessCell row={row} />),
    },
    {
      title: 'Seq', key: 'seq', width: 70, align: 'center', onCell: hideOn('group', 'ref'),
      render: (_, row) => (row.type !== 'line' ? null : editable
        ? <SeqInput key={`${row.key}:${row.sequenceNo}`} row={row} onSeq={handlers.onSeq} />
        : row.sequenceNo),
    },
    {
      title: 'Allow %', key: 'allow', width: 90, align: 'right', onCell: hideOn('group', 'ref'),
      render: (_, row) => (row.type !== 'line' ? null : <AllowCell row={row} editable={editable} onAllow={handlers.onAllow} />),
    },
    ...sizes.map((size, idx) => ({
      title: size, key: `size-${size}`, width: 90, align: 'right', onCell: hideOn('group'),
      // AntD still calls render for colSpan-0 cells, so every column guards its row type.
      render: (_, row) => {
        if (row.type === 'group') return null;
        return row.type === 'ref'
          ? <Text type="secondary">{formatCount(row.base[size])}</Text>
          : <QtyCell row={row} size={size} idx={idx} editable={editable} onQty={handlers.onQty} focusNext={focusNext} />;
      },
    })),
    {
      title: 'Total', key: 'total', width: 90, align: 'right', onCell: hideOn('group'),
      render: (_, row) => {
        if (row.type === 'group') return null;
        return row.type === 'ref'
          ? <Text type="secondary">{formatCount(Object.values(row.base).reduce((s, v) => s + (v || 0), 0))}</Text>
          : <LineTotalCell row={row} />;
      },
    },
    {
      title: 'Reason', key: 'reason', width: 220, onCell: hideOn('group'),
      render: (_, row) => (row.type !== 'line' ? null
        : <ReasonCell row={row} orderAllowancePct={orderAllowancePct} editable={editable} onReason={handlers.onReason} />),
    },
    {
      title: '', key: 'remove', width: 50, fixed: 'right', onCell: hideOn('group'),
      render: (_, row) => (row.type === 'line' && editable ? <RemoveButton row={row} onRemove={handlers.onRemove} /> : null),
    },
  ];
};
