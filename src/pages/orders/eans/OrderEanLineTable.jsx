import { useCallback, useMemo } from 'react';
import { Alert, App, Button, Dropdown, Input, Space, Table, Tag, Typography } from 'antd';
import { CopyOutlined, DownOutlined } from '@ant-design/icons';
import { cellKey, fillBlanksFrom, parseClipboard, placePaste } from './orderEanModel';

const { Text } = Typography;

const MONO = { fontFamily: 'monospace' };
const FULL_WIDTH = { width: '100%' };
const SIZE_COLUMN_WIDTH = 150;
const LIST_STYLE = { margin: 0, paddingLeft: 18 };

/**
 * One order line's EANs: its colour rows down, its sizes across. A block copied from Excel fills from the cell it is
 * pasted into; a three-column list (Colour, Size, EAN) is placed by colour and size. "Same as line" fills this line's
 * blank cells from another line's same colour and size.
 */
const OrderEanLineTable = ({ block, blocks, values, errors, readOnly, onCellChange, onApply }) => {
  const { message } = App.useApp();

  const paste = useCallback((event, rowIndex, sizeIndex) => {
    const text = event.clipboardData?.getData('text/plain') ?? '';
    // One value: the input takes it as it is (a trailing newline from Excel is dropped by the browser)
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return;
    event.preventDefault();
    const { changes, unplaced } = placePaste(block, { rowIndex, sizeIndex }, parseClipboard(text));
    onApply(changes);
    if (unplaced.length > 0) message.warning(`Not pasted: ${unplaced.join('; ')}.`);
  }, [block, onApply, message]);

  const fillFrom = useCallback(({ key }) => {
    const from = blocks.find((b) => String(b.lineNo) === key);
    const changes = from ? fillBlanksFrom(block, from, values) : [];
    if (changes.length === 0) {
      message.info(`Line ${key} has no EAN for a blank cell of this line.`);
      return;
    }
    onApply(changes);
  }, [blocks, block, values, onApply, message]);

  const columns = useMemo(() => [
    {
      title: 'Colour',
      dataIndex: 'colorName',
      key: 'colour',
      fixed: 'left',
      width: 160,
      render: (colour) => <Text strong>{colour || '—'}</Text>,
    },
    ...block.sizes.map((size, sizeIndex) => ({
      title: size,
      key: `size-${size}`,
      width: SIZE_COLUMN_WIDTH,
      render: (_, row, rowIndex) => {
        const value = values[row.colorRowId]?.[size] ?? '';
        if (readOnly) return <span style={MONO}>{value || '—'}</span>;
        return (
          <Input
            name={`ean-${row.colorRowId}-${size}`}
            aria-label={`EAN for ${row.colorName || 'colour'} size ${size}`}
            value={value}
            maxLength={32}
            inputMode="numeric"
            autoComplete="off"
            status={errors[cellKey(row.colorRowId, size)] ? 'error' : undefined}
            style={MONO}
            onChange={(e) => onCellChange(row.colorRowId, size, e.target.value)}
            onPaste={(e) => paste(e, rowIndex, sizeIndex)}
          />
        );
      },
    })),
  ], [block, values, errors, readOnly, onCellChange, paste]);

  const problems = useMemo(() => block.rows.flatMap((row) => block.sizes
    .filter((size) => errors[cellKey(row.colorRowId, size)])
    .map((size) => ({ key: cellKey(row.colorRowId, size), text: errors[cellKey(row.colorRowId, size)] }))), [block, errors]);

  const others = useMemo(() => blocks.filter((b) => b.lineNo !== block.lineNo)
    .map((b) => ({ key: String(b.lineNo), label: `Line ${b.lineNo} · ${b.label}` })), [blocks, block]);

  return (
    <Space orientation="vertical" size={8} style={FULL_WIDTH}>
      <Space wrap>
        <Tag>Line {block.lineNo}</Tag>
        <Text strong>{block.label}</Text>
        {!readOnly && others.length > 0 && (
          <Dropdown menu={{ items: others, onClick: fillFrom }} trigger={['click']}>
            <Button size="small" icon={<CopyOutlined />}>
              Same as line <DownOutlined />
            </Button>
          </Dropdown>
        )}
      </Space>
      <Table
        size="small"
        bordered
        rowKey="colorRowId"
        columns={columns}
        dataSource={block.rows}
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: 'No colours on this line' }}
      />
      {problems.length > 0 && (
        <Alert
          type="error"
          showIcon
          title={problems.length === 1 ? '1 EAN to fix' : `${problems.length} EANs to fix`}
          description={<ul style={LIST_STYLE}>{problems.map((p) => <li key={p.key}>{p.text}</li>)}</ul>}
        />
      )}
    </Space>
  );
};

export default OrderEanLineTable;
