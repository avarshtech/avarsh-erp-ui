import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  App,
  Form,
  Input,
  Select,
  DatePicker,
  InputNumber,
  Button,
  Card,
  Row,
  Col,
  Space,
  Typography,
  Collapse,
  Tag,
  Modal,
  Table,
  Popconfirm,
  FloatButton,
  Tooltip,
  Skeleton,
  Upload,
  Alert,
  Image,
  Segmented,
} from 'antd';
import { numericInputProps, integerInputProps, getZeroClearHandlers, formattedIdKeyDown } from '../../utils/inputHelpers';
import {
  PlusOutlined,
  DeleteOutlined,
  CaretRightOutlined,
  ClockCircleOutlined,
  LoadingOutlined,
  FilePdfOutlined,
  FileImageOutlined,
  FileOutlined,
  DownloadOutlined,
  RobotOutlined,
  UploadOutlined,
  ExclamationCircleOutlined,
  EditOutlined,
} from '@ant-design/icons';
import { ActionButton } from '../../components/buttons';
import PageHeader from '../../components/PageHeader';
import StatusTag from '../../components/StatusTag';
import RecentSuggestionsButton from '../../components/RecentSuggestionsButton';
import { ORDER_STATUS_CONFIG } from '../../utils/statusConfig';
import { useNavigate, useParams } from 'react-router-dom';
import { listPath } from '../../utils/listMemory';
import { toastUnlessHandled } from '../../utils/apiError';
import { orderLineSizes } from '../../utils/orderSizes';
import { orderValidationErrors, COSTING_ID_PATTERN } from '../../utils/orderValidation';
import dayjs from 'dayjs';
import { hasPermission, canSubmitOrder } from '../../utils/permissions';
import { useStore } from '../../context/StoreContext';
import { createOrder, updateOrder, getOrderById, changeOrderStatus } from '../../services/orders/orderService';
import { getBuyers, getBuyerById } from '../../services/master/buyerService';
import { getAllPaymentTerms } from '../../services/master/paymentTermsService';
import { getCostSheetByCostingId, getRecentCostSheets, downloadAttachment } from '../../services/costing/costingService';
import { getAllSizePresets, createSizePreset } from '../../services/master/sizePresetService';
import { extractOrderLine } from '../../services/core/aiService';
import { getStyleById } from '../../services/master/styleService';
import { getFilesByEntity, downloadFileAsBlob } from '../../services/core/fileService';
import {
  ORDER_STATUS,
  EDITABLE_STATUSES,
  COMPONENT_OPTIONS,
  getCurrencySymbol,
  getStatusLabel,
} from '../../utils/orderConstants';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';

const { Title, Text } = Typography;
const { TextArea } = Input;

/** Auto-format costing ID: user types after "CST/" prefix, auto-inserts - and / */
const formatCostingId = (raw, prev = '') => {
  const prefix = 'CST/';
  if (!raw || raw.length < prefix.length) return prefix;
  const isDeleting = raw.length < prev.length;
  if (isDeleting && raw.length <= prefix.length) return prefix;
  let digits = raw.slice(prefix.length).replace(/[^0-9]/g, '');
  // When deleting and the removed char was a separator (- or /),
  // also remove the digit before it so backspace feels natural
  if (isDeleting && prev.length > prefix.length) {
    const removedChar = prev[raw.length]; // char that was just deleted
    if (removedChar === '-' || removedChar === '/') {
      digits = digits.slice(0, -1);
    }
  }
  let result = prefix;
  for (let i = 0; i < digits.length; i++) {
    if (i === 2) result += '-';
    if (i === 4) result += '/';
    result += digits[i];
  }
  // Append separator immediately when segment is complete (not deleting)
  if (!isDeleting) {
    if (digits.length === 2 && !result.endsWith('-')) result += '-';
    if (digits.length === 4 && !result.endsWith('/')) result += '/';
  }
  return result;
};

// ==================== COSTING ATTACHMENTS PREVIEW ====================

const formatBytes = (bytes) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getFileIcon = (fileType) => {
  if (!fileType) return <FileOutlined style={{ fontSize: 28, color: '#8c8c8c' }} />;
  if (fileType === 'application/pdf') return <FilePdfOutlined style={{ fontSize: 28, color: 'var(--error-color)' }} />;
  if (fileType.startsWith('image/')) return <FileImageOutlined style={{ fontSize: 28, color: 'var(--warning-color)' }} />;
  return <FileOutlined style={{ fontSize: 28, color: 'var(--primary-color)' }} />;
};

/**
 * Row keys for newly added lines. Date.now() repeats when two rows are added
 * inside the same millisecond — a fast double-click on "Add Color" was enough —
 * which gives React duplicate keys and lets the rows swap state. A saved row's key is built from its
 * database id (c_21, line_7), so a new row's key carries its own "new_" prefix and can never take one.
 */
let rowKeySeq = 0;
const nextRowKey = (prefix) => `new_${prefix}_${++rowKeySeq}`;

const CostingAttachmentCard = ({ attachment }) => {
  const { message } = App.useApp();
  const [blobUrl, setBlobUrl] = useState(null);
  const isImage = attachment.fileType?.startsWith('image/');

  useEffect(() => {
    if (!isImage) return;
    let objectUrl;
    downloadAttachment(attachment.id, { silent: true })
      .then((blob) => { objectUrl = URL.createObjectURL(blob); setBlobUrl(objectUrl); })
      .catch(() => {});
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [attachment.id, isImage]);

  const handleDownload = async () => {
    try {
      const blob = await downloadAttachment(attachment.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = attachment.fileName; a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toastUnlessHandled(message, e, 'Download failed');
    }
  };

  return (
    <Tooltip title={attachment.fileName}>
      <div style={{
        width: 140, border: '1px solid var(--border-color, #e5e7eb)',
        borderRadius: 8, overflow: 'hidden', background: 'var(--card-bg, #fff)', flexShrink: 0,
      }}>
        <div
          onClick={handleDownload}
          style={{
            height: 88, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'var(--bg-secondary, #f8fafc)', borderBottom: '1px solid var(--border-color, #e5e7eb)',
            cursor: 'pointer', overflow: 'hidden', position: 'relative',
          }}
        >
          {isImage && blobUrl
            ? <img src={blobUrl} alt={attachment.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : getFileIcon(attachment.fileType)
          }
          <div style={{
            position: 'absolute', bottom: 4, right: 4,
            background: 'rgba(0,0,0,0.45)', borderRadius: 4, padding: '2px 5px',
            color: '#fff', fontSize: 10, display: 'flex', alignItems: 'center', gap: 3,
          }}>
            <DownloadOutlined style={{ fontSize: 10 }} /> Download
          </div>
        </div>
        <div style={{ padding: '6px 8px' }}>
          <Text style={{
            fontSize: 11, display: 'block', overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {attachment.fileName}
          </Text>
          <Text type="secondary" style={{ fontSize: 10 }}>{formatBytes(attachment.fileSize)}</Text>
        </div>
      </div>
    </Tooltip>
  );
};

// ==================== COMPONENT DETAILS DIALOG ====================

const ComponentDialog = ({ open, components, onSave, onCancel }) => {
  const { message } = App.useApp();
  const [rows, setRows] = useState(() =>
    components && components.length > 0
      ? components
      : [
          { key: 'c1', name: '', description: '', qtyPerSet: 1 },
          { key: 'c2', name: '', description: '', qtyPerSet: 1 },
        ]
  );

  // Sync when components prop changes (e.g. reopening)
  useEffect(() => {
    if (open) {
      setRows(
        components && components.length > 0
          ? components
          : [
              { key: 'c1', name: '', description: '', qtyPerSet: 1 },
              { key: 'c2', name: '', description: '', qtyPerSet: 1 },
            ]
      );
    }
  }, [open, components]);

  const handleChange = (key, field, value) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  };

  const handleAdd = () => {
    setRows((prev) => [
      ...prev,
      { key: nextRowKey('c'), name: '', description: '', qtyPerSet: 1 },
    ]);
  };

  const handleRemove = (key) => {
    if (rows.length <= 2) {
      message.warning('At least 2 components are required for Multiple');
      return;
    }
    setRows((prev) => prev.filter((r) => r.key !== key));
  };

  const handleOk = () => {
    const allNamed = rows.every((r) => r.name.trim());
    if (!allNamed) {
      message.error('Component name is required for all rows');
      return;
    }
    onSave(rows);
  };

  const columns = [
    {
      title: 'Component Name *',
      dataIndex: 'name',
      render: (v, r) => (
        <Input name="name"
          size="small"
          value={v}
          placeholder="e.g. Top, Bottom, Jacket"
          onChange={(e) => handleChange(r.key, 'name', e.target.value)}
        />
      ),
    },
    {
      title: 'Description',
      dataIndex: 'description',
      render: (v, r) => (
        <Input name="description"
          size="small"
          value={v}
          placeholder="Optional"
          onChange={(e) => handleChange(r.key, 'description', e.target.value)}
        />
      ),
    },
    {
      title: 'Qty / Set',
      dataIndex: 'qtyPerSet',
      width: 90,
      render: (v, r) => (
        <InputNumber name="qtyPerSet"
          size="small"
          min={1}
          controls={false}
          value={v}
          onChange={(val) => handleChange(r.key, 'qtyPerSet', val || 1)}
          style={{ width: '100%' }}
          {...integerInputProps}
        />
      ),
    },
    {
      title: '',
      width: 40,
      render: (_, r) => (
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => handleRemove(r.key)}
        />
      ),
    },
  ];

  return (
    <Modal
      title="Component Details"
      open={open}
      onOk={handleOk}
      onCancel={onCancel}
      okText="Save Components"
      width={640}
      centered
      styles={{ body: { maxHeight: '70vh', overflowY: 'auto' } }}
    >
      <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
        Define the individual parts of this multi-component garment (e.g. Top + Bottom for a 2-piece set, Jacket + Trousers for a suit).
      </Text>
      <Table
        dataSource={rows}
        rowKey="key"
        columns={columns}
        pagination={false}
        size="small"
        style={{ marginBottom: 8 }}
      />
      <Button type="dashed" size="small" icon={<PlusOutlined />} onClick={handleAdd}>
        Add Component
      </Button>
    </Modal>
  );
};

// ==================== SIZE BREAKDOWN TABLE ====================

const SizeBreakdownTable = ({ line, currency, onLineChange, readOnly, sizePresets = [] }) => {
  const { message } = App.useApp();
  const {
    sizes = [],
    sizePrices = {},
    colorRows = [],
    sizePreset,
    customSizes = [],
  } = line;

  const currSymbol = getCurrencySymbol(currency);
  const [bulkPrice, setBulkPrice] = useState(line.basePrice || 0);

  // Apply bulk price to all sizes
  const handleApplyBulkPrice = () => {
    if (bulkPrice === null || bulkPrice === undefined) return;
    const newPrices = {};
    sizes.forEach((s) => { newPrices[s] = bulkPrice; });
    const newColorRows = colorRows.map((row) => {
      const rowValue = sizes.reduce((sum, s) => sum + (row.quantities?.[s] || 0) * (bulkPrice || 0), 0);
      return { ...row, rowValue };
    });
    onLineChange({ sizePrices: newPrices, colorRows: newColorRows });
    message.success('Price applied to all sizes');
  };

  // Handle size preset change
  const handlePresetChange = (preset) => {
    const presetData = sizePresets.find((p) => p.id === preset);
    const newSizes = preset === 'CUSTOM' ? customSizes : (presetData?.sizes || []);
    const newSizePrices = {};
    newSizes.forEach((s) => {
      newSizePrices[s] = sizePrices[s] || line.basePrice || 0;
    });
    // Remap existing color row quantities to new sizes
    const newColorRows = colorRows.map((row) => {
      const newQty = {};
      newSizes.forEach((s) => {
        newQty[s] = row.quantities?.[s] || 0;
      });
      const total = Object.values(newQty).reduce((a, b) => a + b, 0);
      const rowValue = newSizes.reduce((sum, s) => sum + (newQty[s] || 0) * (newSizePrices[s] || 0), 0);
      return { ...row, quantities: newQty, total, rowValue };
    });
    onLineChange({
      sizePreset: preset,
      sizes: newSizes,
      sizePrices: newSizePrices,
      colorRows: newColorRows,
    });
  };

  // Handle custom size tags change
  // UNWIRED: the only writer of customSizes. Nothing calls it, and the size
  // preset dropdown never offers the CUSTOM option that would read it.
  // eslint-disable-next-line no-unused-vars
  const handleCustomSizesChange = (tags) => {
    const newSizePrices = {};
    tags.forEach((s) => {
      newSizePrices[s] = sizePrices[s] || line.basePrice || 0;
    });
    const newColorRows = colorRows.map((row) => {
      const newQty = {};
      tags.forEach((s) => {
        newQty[s] = row.quantities?.[s] || 0;
      });
      const total = Object.values(newQty).reduce((a, b) => a + b, 0);
      const rowValue = tags.reduce((sum, s) => sum + (newQty[s] || 0) * (newSizePrices[s] || 0), 0);
      return { ...row, quantities: newQty, total, rowValue };
    });
    onLineChange({
      customSizes: tags,
      sizes: tags,
      sizePrices: newSizePrices,
      colorRows: newColorRows,
    });
  };

  // Handle size price change
  const handleSizePriceChange = (size, price) => {
    const newPrices = { ...sizePrices, [size]: price || 0 };
    const newColorRows = colorRows.map((row) => {
      const rowValue = sizes.reduce((sum, s) => sum + (row.quantities?.[s] || 0) * (newPrices[s] || 0), 0);
      return { ...row, rowValue };
    });
    onLineChange({ sizePrices: newPrices, colorRows: newColorRows });
  };

  // Handle quantity change
  const handleQtyChange = (colorKey, size, qty) => {
    const newColorRows = colorRows.map((row) => {
      if (row.key !== colorKey) return row;
      const newQty = { ...row.quantities, [size]: qty || 0 };
      const total = sizes.reduce((sum, s) => sum + (newQty[s] || 0), 0);
      const rowValue = sizes.reduce((sum, s) => sum + (newQty[s] || 0) * (sizePrices[s] || 0), 0);
      return { ...row, quantities: newQty, total, rowValue };
    });
    onLineChange({ colorRows: newColorRows });
  };

  // Handle color name change
  const handleColorNameChange = (colorKey, name) => {
    const newColorRows = colorRows.map((row) =>
      row.key === colorKey ? { ...row, colorName: name } : row
    );
    onLineChange({ colorRows: newColorRows });
  };

  // Add color row
  const handleAddColor = () => {
    const newKey = nextRowKey('c');
    const quantities = {};
    sizes.forEach((s) => { quantities[s] = 0; });
    onLineChange({
      colorRows: [
        ...colorRows,
        { key: newKey, colorName: '', quantities, total: 0, rowValue: 0 },
      ],
    });
  };

  // Remove color row
  const handleRemoveColor = (colorKey) => {
    if (colorRows.length <= 1) {
      message.warning('At least one color row is required');
      return;
    }
    onLineChange({ colorRows: colorRows.filter((r) => r.key !== colorKey) });
  };

  // Compute column totals
  const colTotals = {};
  const colValues = {};
  sizes.forEach((s) => { colTotals[s] = 0; colValues[s] = 0; });
  colorRows.forEach((row) => {
    sizes.forEach((s) => {
      colTotals[s] += row.quantities?.[s] || 0;
      colValues[s] += (row.quantities?.[s] || 0) * (sizePrices[s] || 0);
    });
  });
  const grandQty = Object.values(colTotals).reduce((a, b) => a + b, 0);
  const grandValue = Object.values(colValues).reduce((a, b) => a + b, 0);

  return (
    <div>
      {/* Size preset selector */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <Space>
          <Text strong style={{ fontSize: 13 }}>Size Preset: <span style={{ color: 'var(--error-color)' }}>*</span></Text>
          <Select
            style={{ width: 180 }}
            value={sizePreset || undefined}
            placeholder="Select size preset"
            onChange={handlePresetChange}
            disabled={readOnly}
            options={sizePresets.map((p) => ({
              value: p.id,
              label: p.name,
            }))}
          />
        </Space>

        <Space size={12} align="center">
          {!readOnly && sizes.length > 0 && (
            <Space
              size={8}
              align="center"
              style={{
                background: 'var(--bg-secondary, #f8fafc)',
                border: '1px solid var(--border-color, #e5e7eb)',
                borderRadius: 8,
                padding: '6px 10px',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                Set price for all sizes:
              </Text>
              <InputNumber name="bulkPrice"
                min={0}
                step={0.01}
                precision={2}
                value={bulkPrice}
                onChange={(v) => setBulkPrice(v || 0)}
                style={{ width: 100, height: 32 }}
                placeholder="0.00"
                {...numericInputProps}
              />
              <Button type="primary" style={{ height: 32 }} onClick={handleApplyBulkPrice}>
                Apply All
              </Button>
            </Space>
          )}
          {!readOnly && sizes.length > 0 && (
            <Button
              type="link"
              icon={<PlusOutlined />}
              onClick={handleAddColor}
            >
              Add Color
            </Button>
          )}
        </Space>
      </div>

      {/* Matrix table */}
      {sizes.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-secondary, #f8fafc)' }}>
                <th style={{ ...thStyle, minWidth: 180 }}>
                  Color/Print <span style={{ color: 'var(--error-color)' }}>*</span>
                </th>
                {sizes.map((s) => (
                  <th key={s} style={{ ...thStyle, textAlign: 'center', minWidth: 80 }}>{s}</th>
                ))}
                <th style={{ ...thStyle, textAlign: 'right', minWidth: 80 }}>Total</th>
                <th style={{ ...thStyle, textAlign: 'right', minWidth: 100 }}>Value</th>
                {!readOnly && <th style={{ ...thStyle, width: 40 }}></th>}
              </tr>
            </thead>
            <tbody>
              {/* Price Row */}
              <tr style={{ backgroundColor: 'var(--primary-light)' }}>
                <td style={tdStyle}>
                  <Text strong style={{ fontSize: 12, color: 'var(--primary-color)' }}>
                    Price{currency ? ` (${currency})` : ''}
                  </Text>
                </td>
                {sizes.map((s) => (
                  <td key={s} style={{ ...tdStyle, textAlign: 'center' }}>
                    {readOnly ? (
                      <Text style={{ color: 'var(--primary-color)' }}>{(sizePrices[s] || 0).toFixed(2)}</Text>
                    ) : (
                      <InputNumber name="sizePrice"
                        size="small"
                        min={0}
                        step={0.01}
                        precision={2}
                        placeholder="0.00"
                        value={sizePrices[s]}
                        onChange={(v) => handleSizePriceChange(s, v)}
                        style={{ width: '100%' }}
                        {...numericInputProps}
                        {...getZeroClearHandlers(sizePrices[s], (v) => handleSizePriceChange(s, v))}
                      />
                    )}
                  </td>
                ))}
                <td style={tdStyle}></td>
                <td style={tdStyle}></td>
                {!readOnly && <td style={tdStyle}></td>}
              </tr>

              {/* Color Rows */}
              {colorRows.map((row) => (
                <tr key={row.key}>
                  <td style={tdStyle}>
                    {readOnly ? (
                      <Text>{row.colorName || '-'}</Text>
                    ) : (
                      <Input name="colorPrintName"
                        size="small"
                        placeholder="Color/Print name *"
                        value={row.colorName}
                        onChange={(e) => handleColorNameChange(row.key, e.target.value)}
                        style={{ width: '100%' }}
                      />
                    )}
                  </td>
                  {sizes.map((s) => (
                    <td key={s} style={{ ...tdStyle, textAlign: 'center' }}>
                      {readOnly ? (
                        <Text>{row.quantities?.[s] || 0}</Text>
                      ) : (
                        <InputNumber name="sizeQuantity"
                          size="small"
                          min={0}
                          step={1}
                          placeholder="0"
                          value={row.quantities?.[s]}
                          onChange={(v) => handleQtyChange(row.key, s, v)}
                          style={{ width: '100%' }}
                          {...integerInputProps}
                          {...getZeroClearHandlers(row.quantities?.[s], (v) => handleQtyChange(row.key, s, v))}
                        />
                      )}
                    </td>
                  ))}
                  <td style={{ ...tdStyle, textAlign: 'right' }}>
                    <Text strong>{(row.total || 0).toLocaleString('en-IN')}</Text>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>
                    <Text>{`${currSymbol} ${(row.rowValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</Text>
                  </td>
                  {!readOnly && (
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <Popconfirm
                        title="Remove this color?"
                        onConfirm={() => handleRemoveColor(row.key)}
                        okText="Yes"
                        cancelText="No"
                      >
                        <Button type="text" danger size="small" icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </td>
                  )}
                </tr>
              ))}

              {/* Total Qty Row */}
              <tr style={{ backgroundColor: 'var(--bg-secondary, #f8fafc)' }}>
                <td style={tdStyle}><Text strong>Total Qty</Text></td>
                {sizes.map((s) => (
                  <td key={s} style={{ ...tdStyle, textAlign: 'center' }}>
                    <Text strong>{colTotals[s]}</Text>
                  </td>
                ))}
                <td style={{ ...tdStyle, textAlign: 'right' }}>
                  <Text strong style={{ color: grandQty > 0 ? 'var(--success-color, #10b981)' : 'var(--error-color)', fontSize: 14 }}>
                    {grandQty.toLocaleString('en-IN')}
                  </Text>
                </td>
                <td style={tdStyle}></td>
                {!readOnly && <td style={tdStyle}></td>}
              </tr>

              {/* Total Value Row */}
              <tr style={{ backgroundColor: 'var(--secondary-light)' }}>
                <td style={tdStyle}><Text strong>Total Value</Text></td>
                {sizes.map((s) => (
                  <td key={s} style={{ ...tdStyle, textAlign: 'center' }}>
                    <Text style={{ fontSize: 11 }}>
                      {`${currSymbol} ${colValues[s].toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </Text>
                  </td>
                ))}
                <td style={tdStyle}></td>
                <td style={{ ...tdStyle, textAlign: 'right' }}>
                  <Text strong style={{ color: 'var(--success-color, #10b981)', fontSize: 14 }}>
                    {`${currSymbol} ${grandValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </Text>
                </td>
                {!readOnly && <td style={tdStyle}></td>}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {sizes.length === 0 && (
        <div style={{ padding: 24, textAlign: 'center', color: '#999' }}>
          Select a size preset to configure the size breakdown
        </div>
      )}
    </div>
  );
};

// ==================== QUICK-ADD SIZE PRESET MODAL ====================

const QuickAddSizePresetModal = ({ open, sizes, onSuccess, onCancel }) => {
  const { message } = App.useApp();
  const [presetName, setPresetName] = useState('');
  const [category, setCategory] = useState('');
  const [region, setRegion] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!presetName.trim()) {
      message.warning('Please enter a preset name');
      return;
    }
    setSaving(true);
    try {
      const response = await createSizePreset({
        name: presetName.trim(),
        category: category || null,
        region: region || null,
        sizes,
        active: true,
      });
      message.success(`Size preset "${presetName}" created successfully`);
      onSuccess(response.data);
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to create size preset');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Quick Add Size Preset"
      open={open}
      onCancel={onCancel}
      onOk={handleSave}
      confirmLoading={saving}
      okText="Create & Use"
      centered
      destroyOnHidden
      afterClose={() => {
        setPresetName('');
        setCategory('');
        setRegion('');
      }}
    >
      <Alert
        type="info"
        showIcon
        icon={<ExclamationCircleOutlined />}
        title="New sizes detected from buyer PO"
        description={
          <span>
            The extracted sizes <strong>[{sizes.join(', ')}]</strong> don't match any existing size preset.
            Create a new preset to continue.
          </span>
        }
        style={{ marginBottom: 16 }}
      />
      <Form layout="vertical">
        <Form.Item label="Preset Name" required>
          <Input name="presetName"
            placeholder='e.g. "US Women XS-3XL"'
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="Sizes (from document)">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {sizes.map((s) => (
              <Tag key={s} color="blue">{s}</Tag>
            ))}
          </div>
        </Form.Item>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item label="Category">
              <Select
                placeholder="Select category"
                value={category || undefined}
                onChange={setCategory}
                allowClear
                options={[
                  { value: 'Adult', label: 'Adult' },
                  { value: 'Children', label: 'Children' },
                  { value: 'Numeric', label: 'Numeric' },
                  { value: 'Custom', label: 'Custom' },
                ]}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="Region">
              <Select
                placeholder="Select region"
                value={region || undefined}
                onChange={setRegion}
                allowClear
                options={[
                  { value: 'US', label: 'US' },
                  { value: 'EU', label: 'EU' },
                  { value: 'UK', label: 'UK' },
                  { value: 'Asia', label: 'Asia' },
                  { value: 'Global', label: 'Global' },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  );
};

// Cell styles
const thStyle = {
  padding: '8px 6px',
  borderBottom: '2px solid var(--border-color, #e5e7eb)',
  textAlign: 'left',
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: 'nowrap',
};

const tdStyle = {
  padding: '4px 6px',
  borderBottom: '1px solid var(--border-color, #f0f0f0)',
  whiteSpace: 'nowrap',
};

// An order keeps the date it was first saved with; only a new order is dated today. Lead times count from it.
const orderDateOf = (order) => (order?.orderDate ? dayjs(order.orderDate) : dayjs());

// ==================== EMPTY LINE TEMPLATE ====================

const createEmptyLine = () => ({
  key: nextRowKey('line'),
  lineId: null, // backend ID — null for new lines
  buyerPoNo: '',
  destination: '',
  dispatchDate: null,
  sizePreset: undefined,
  customSizes: [],
  sizes: [],
  sizePrices: {},
  colorRows: [
    { key: nextRowKey('c'), colorName: '', quantities: {}, total: 0, rowValue: 0 },
  ],
  lineQty: 0,
  lineTotal: 0,
});

// ==================== ORDER FORM ====================

const OrderForm = () => {
  const { message, modal, notification } = App.useApp();
  const navigate = useNavigate();
  const { id } = useParams();
  const [form] = Form.useForm();
  const dataInitRef = useRef(false);
  const [isDirty, setIsDirty] = useState(false);
  const { clearDirty } = useUnsavedChanges(isDirty);

  // Core state
  const [orderLines, setOrderLines] = useState(() => [createEmptyLine()]);
  const [pageLoading, setPageLoading] = useState(!!id);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [existingOrder, setExistingOrder] = useState(null);
  const [entityVersion, setEntityVersion] = useState(null);
  const [activeKeys, setActiveKeys] = useState([]);

  // Costing lookup
  const [costingLoading, setCostingLoading] = useState(false);
  const [costingAttachments, setCostingAttachments] = useState([]);
  const [recentCostings, setRecentCostings] = useState([]);

  // Buyer data
  const [buyers, setBuyers] = useState([]);
  const [buyersLoading, setBuyersLoading] = useState(false);

  // Payment terms data
  const [paymentTermsList, setPaymentTermsList] = useState([]);
  const [paymentTermsLoading, setPaymentTermsLoading] = useState(false);

  // Size presets data
  const [sizePresetsList, setSizePresetsList] = useState([]);
  // Read by populateForm, which must not re-run when the presets arrive.
  const sizePresetsRef = useRef([]);

  // Style reference (from costing lookup)
  const [resolvedStyleId, setResolvedStyleId] = useState(null);
  const [resolvedGarmentName, setResolvedGarmentName] = useState('');

  // Style image (view-only)
  const [styleImageUrl, setStyleImageUrl] = useState(null);
  const [styleImageLoading, setStyleImageLoading] = useState(false);
  const imageLoadIdRef = useRef(0);

  // Component dialog
  const [componentModalVisible, setComponentModalVisible] = useState(false);
  const [formComponents, setFormComponents] = useState([]);

  // AI extraction state
  const [extractingLineKey, setExtractingLineKey] = useState(null);
  const [quickAddSizes, setQuickAddSizes] = useState([]);
  const [quickAddModalOpen, setQuickAddModalOpen] = useState(false);
  const [pendingExtraction, setPendingExtraction] = useState(null); // holds { lineKey, data } while waiting for preset creation
  const [lineExtractionMsg, setLineExtractionMsg] = useState({}); // { [lineKey]: { type, text } }
  const lineExtractionTimers = useRef({});

  // The order a Submit saved but could not confirm (the status call failed): { id, version, orderNo, payload }.
  // A retry confirms that record, saving it again only if the form changed since, and Save as Draft updates it,
  // so a failed confirm never leads to a second order.
  const unconfirmedRef = useRef(null);

  // The costing ID whose lookup last succeeded (or the loaded order's own), and the fabric description the
  // style master last wrote: a description that differs from it was typed by the user and is never overwritten.
  const verifiedCostingRef = useRef(null);
  const autoFabricRef = useRef('');

  const isEdit = !!id;

  // Fetch recently created costings (suggestions) — only relevant when creating a new order
  useEffect(() => {
    if (isEdit) return;
    getRecentCostSheets({ silent: true }).then(setRecentCostings).catch(() => setRecentCostings([]));
  }, [isEdit]);

  const recentCostingItems = useMemo(
    () => recentCostings.map((c) => ({
      value: c.costingId,
      label: [c.costingId, c.styleNo, c.buyerName].filter(Boolean).join(' · '),
    })),
    [recentCostings],
  );

  const orderStatus = existingOrder?.status;
  const isReferredBack = orderStatus === ORDER_STATUS.REFERRED_BACK;
  const canSaveAsDraft = isEdit
    ? hasPermission('orders', 'update') && orderStatus === ORDER_STATUS.DRAFT
    : hasPermission('orders', 'add');
  const canSubmit = canSubmitOrder();

  // Watch form values
  const formCurrency = Form.useWatch('currency', form);
  const watchedBuyerId = Form.useWatch('buyerId', form);
  const watchedStyleNo = Form.useWatch('styleNo', form);
  const watchedOrderType = Form.useWatch('orderType', form);
  // Sample orders skip costing (bulk costing is raised only after the buyer confirms
  // the sample), so buyer/style/season fields become directly editable in sample mode.
  const isSample = watchedOrderType === 'SAMPLE';
  const { invalidateCache } = useStore();

  // The active buyers, plus the loaded order's own buyer when it has been deactivated since: an edit keeps that
  // buyer's name (on screen and in the saved order) instead of blanking it.
  const buyerList = useMemo(() => {
    const ownId = existingOrder?.buyerId;
    if (ownId == null || buyers.some((b) => b.id === ownId)) return buyers;
    return [...buyers, { id: ownId, name: existingOrder.buyerName || '' }];
  }, [buyers, existingOrder]);

  // Buyer destinations derived from selected buyer
  const buyerDestinations = useMemo(() => {
    const buyer = buyers.find((b) => b.id === watchedBuyerId);
    return (buyer?.shippingLocations || [])
      .filter((l) => l.active !== false)
      .map((loc) => ({
        value: loc.label || [loc.city, loc.country].filter(Boolean).join(', '),
        label: loc.label || [loc.city, loc.country].filter(Boolean).join(', '),
      }));
  }, [buyers, watchedBuyerId]);

  // Load dropdown data (buyers, payment terms, size presets) — merged to avoid double calls in StrictMode
  useEffect(() => {
    if (dataInitRef.current) return;
    dataInitRef.current = true;

    setBuyersLoading(true);
    getBuyers()
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.content || []);
        setBuyers(list.filter((b) => b.active !== false));
      })
      .catch((e) => { toastUnlessHandled(message, e, 'Could not load buyers from server'); setBuyers([]); })
      .finally(() => setBuyersLoading(false));

    setPaymentTermsLoading(true);
    getAllPaymentTerms()
      .then((response) => {
        const list = Array.isArray(response?.data) ? response.data : [];
        setPaymentTermsList(list.filter((pt) => pt.active !== false));
      })
      .catch((e) => toastUnlessHandled(message, e, 'Could not load payment terms'))
      .finally(() => setPaymentTermsLoading(false));

    getAllSizePresets()
      .then((response) => {
        const list = Array.isArray(response?.data) ? response.data : [];
        const active = list.filter((p) => p.active !== false);
        sizePresetsRef.current = active;
        setSizePresetsList(active);
        // A saved order loaded before the presets shows its sizes in garment order; put each line
        // in its own preset's order now.
        setOrderLines((prev) => {
          let changed = false;
          const next = prev.map((l) => {
            if (!l.sizes?.length) return l;
            const ordered = orderLineSizes(l, active);
            if (ordered.join('\u0000') === l.sizes.join('\u0000')) return l;
            changed = true;
            return { ...l, sizes: ordered };
          });
          return changed ? next : prev;
        });
      })
      .catch((e) => toastUnlessHandled(message, e, 'Could not load size presets'));
  }, []);

  // Populate form fields from an order object
  const populateForm = useCallback((order) => {
    setExistingOrder(order);
    setEntityVersion(order.version);
    verifiedCostingRef.current = order.costingId || null;
    autoFabricRef.current = order.fabricDescription || '';
    setResolvedStyleId(order.styleId || null);
    setResolvedGarmentName(order.garmentName || '');
    if (order.styleId) loadStyleImage(order.styleId);
    form.setFieldsValue({
      orderType: order.orderType || 'BULK',
      costingId: order.costingId || 'CST/',
      buyerId: order.buyerId,
      styleNo: order.styleNo,
      garmentType: order.garmentType,
      season: order.season,
      fabricDescription: order.fabricDescription || '',
      material: order.material || undefined,
      component: order.component,
      currency: order.currency,
      paymentTerms: order.paymentTermsId,
      paymentDays: order.paymentDays,
      remarks: order.remarks,
    });
    if (order.components?.length > 0) setFormComponents(order.components);
    const lines = (order.orderLines || []).map((l) => ({
      key: l.id ? `line_${l.id}` : nextRowKey('line'),
      lineId: l.id || null,
      buyerPoNo: l.buyerPoNo || '',
      destination: l.destination || '',
      dispatchDate: l.dispatchDate ? dayjs(l.dispatchDate) : null,
      sizePreset: l.sizePresetId,
      customSizes: [],
      sizes: orderLineSizes(l, sizePresetsRef.current),
      sizePrices: l.sizePrices || {},
      colorRows: (l.colorRows || []).map((c) => ({
        key: c.id ? `c_${c.id}` : nextRowKey('c'),
        colorName: c.colorName || '',
        quantities: c.quantities || {},
        total: c.total || 0,
        rowValue: c.rowValue || 0,
      })),
      lineQty: l.lineQty || 0,
      lineTotal: l.lineTotal || 0,
    }));
    setOrderLines(lines.length > 0 ? lines : [createEmptyLine()]);
    setActiveKeys(lines.map((l) => l.key));
  }, [form]);

  // Reset form state when switching from edit to new order
  useEffect(() => {
    if (!id) {
      form.resetFields();
      setExistingOrder(null);
      setEntityVersion(null);
      unconfirmedRef.current = null;
      verifiedCostingRef.current = null;
      autoFabricRef.current = '';
      setOrderLines([createEmptyLine()]);
      setActiveKeys([]);
      setCostingAttachments([]);
      setFormComponents([]);
      // The same form instance serves edit and new: an edited order's style must not carry over.
      setResolvedStyleId(null);
      setResolvedGarmentName('');
      setIsDirty(false);
      setPageLoading(false);
      setStyleImageUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return null; });
      setStyleImageLoading(false);
    }
  }, [id, form]);

  // Load existing order for edit. Always from the API: the list's row in history state can be
  // older than the record (and survives F5), so editing it would save a stale version.
  useEffect(() => {
    if (!id) return;
    const loadOrder = async () => {
      try {
        const order = await getOrderById(id);
        if (!EDITABLE_STATUSES.includes(order.status)) {
          message.warning('This order cannot be edited in its current status');
          navigate(listPath('/orders/list'));
          return;
        }
        populateForm(order);
      } catch (e) {
        toastUnlessHandled(message, e, 'Failed to load order');
        navigate(listPath('/orders/list'));
      } finally {
        // Defer so React paints the form with populated values before hiding the skeleton
        requestAnimationFrame(() => setPageLoading(false));
      }
    };
    loadOrder();
  }, [id, populateForm, navigate]);

  // Recalculate line totals
  const recalcLine = useCallback((line) => {
    const lineQty = (line.colorRows || []).reduce((sum, r) => sum + (r.total || 0), 0);
    const lineTotal = (line.colorRows || []).reduce((sum, r) => sum + (r.rowValue || 0), 0);
    return { ...line, lineQty, lineTotal };
  }, []);

  // Handle line field changes
  const handleLineChange = useCallback((lineKey, changes) => {
    setOrderLines((prev) =>
      prev.map((line) => {
        if (line.key !== lineKey) return line;
        return recalcLine({ ...line, ...changes });
      })
    );
    setIsDirty(true);
  }, [recalcLine]);

  // Add order line
  const handleAddLine = () => {
    const newLine = createEmptyLine();
    setOrderLines((prev) => [...prev, newLine]);
    setActiveKeys((prev) => [...prev, newLine.key]);
    setIsDirty(true);
  };

  // Remove order line
  const handleRemoveLine = (lineKey) => {
    if (orderLines.length <= 1) {
      message.warning('At least one order line is required');
      return;
    }
    // Clean up blob URL for the removed line
    const removed = orderLines.find((l) => l.key === lineKey);
    if (removed?._imagePreviewUrl) URL.revokeObjectURL(removed._imagePreviewUrl);
    setOrderLines((prev) => prev.filter((l) => l.key !== lineKey));
    setActiveKeys((prev) => prev.filter((k) => k !== lineKey));
    setIsDirty(true);
  };

  // ==================== STYLE IMAGE LOADER ====================

  const loadStyleImage = async (selectedStyleId) => {
    const loadId = ++imageLoadIdRef.current;
    setStyleImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (!selectedStyleId) {
      setStyleImageLoading(false);
      return;
    }
    setStyleImageLoading(true);
    try {
      const files = await getFilesByEntity('STYLE', selectedStyleId, { silent: true });
      if (loadId !== imageLoadIdRef.current) return;
      const img = (files || []).find((f) => ['IMAGE', 'PHOTO'].includes(f.fileCategory));
      if (!img) return;
      const blob = await downloadFileAsBlob(img.fileId, { silent: true });
      if (loadId !== imageLoadIdRef.current) return;
      setStyleImageUrl(URL.createObjectURL(blob));
    } catch {
      // Image not found or failed to load — non-critical
    } finally {
      if (loadId === imageLoadIdRef.current) setStyleImageLoading(false);
    }
  };

  // Cleanup style image blob URL on unmount
  useEffect(() => {
    return () => {
      setStyleImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);

  // ==================== AI EXTRACTION ====================

  /** Dismiss a line message with fade-out, then remove from state */
  const dismissLineMessage = useCallback((lineKey) => {
    // Mark as fading
    setLineExtractionMsg((prev) => {
      if (!prev[lineKey]) return prev;
      return { ...prev, [lineKey]: { ...prev[lineKey], fading: true } };
    });
    // Remove after transition completes
    setTimeout(() => {
      setLineExtractionMsg((prev) => {
        const next = { ...prev };
        delete next[lineKey];
        return next;
      });
    }, 500);
  }, []);

  /** Show an inline message on a specific order line, auto-dismiss after duration */
  const showLineMessage = useCallback((lineKey, type, text, durationMs = 15000) => {
    // Clear any existing timer for this line
    if (lineExtractionTimers.current[lineKey]) {
      clearTimeout(lineExtractionTimers.current[lineKey]);
    }
    setLineExtractionMsg((prev) => ({ ...prev, [lineKey]: { type, text, fading: false } }));
    lineExtractionTimers.current[lineKey] = setTimeout(() => {
      dismissLineMessage(lineKey);
      delete lineExtractionTimers.current[lineKey];
    }, durationMs);
  }, [dismissLineMessage]);

  /**
   * Find a matching size preset for the extracted sizes.
   * Returns the preset if all extracted sizes are contained in a preset's sizes (order-independent).
   */
  const findMatchingSizePreset = useCallback((extractedSizes) => {
    if (!extractedSizes?.length) return null;
    const normalized = extractedSizes.map((s) => s.trim().toUpperCase());
    return sizePresetsList.find((preset) => {
      const presetNorm = (preset.sizes || []).map((s) => s.trim().toUpperCase());
      return normalized.length === presetNorm.length &&
        normalized.every((s) => presetNorm.includes(s));
    }) || null;
  }, [sizePresetsList]);

  /**
   * Apply extracted data to an order line.
   */
  const applyExtractionToLine = useCallback((lineKey, data, presetId, presetSizes) => {
    setOrderLines((prev) =>
      prev.map((line) => {
        if (line.key !== lineKey) return line;

        const sizes = presetSizes;
        // Map sizePrices — convert BigDecimal strings to numbers, use preset size order
        const sizePrices = {};
        sizes.forEach((s) => {
          const extracted = data.sizePrices;
          if (extracted) {
            // Try exact match first, then case-insensitive
            const val = extracted[s] ?? extracted[s.toUpperCase()] ?? extracted[s.toLowerCase()];
            sizePrices[s] = val != null ? Number(val) : 0;
          } else {
            sizePrices[s] = 0;
          }
        });

        // Build color rows from extraction
        const colorRows = (data.colorRows || []).map((cr) => {
          const quantities = {};
          sizes.forEach((s) => {
            const q = cr.quantities;
            if (q) {
              const val = q[s] ?? q[s.toUpperCase()] ?? q[s.toLowerCase()];
              quantities[s] = val != null ? Number(val) : 0;
            } else {
              quantities[s] = 0;
            }
          });
          const total = Object.values(quantities).reduce((a, b) => a + b, 0);
          const rowValue = sizes.reduce(
            (sum, s) => sum + (quantities[s] || 0) * (sizePrices[s] || 0),
            0
          );
          return {
            key: nextRowKey('c'),
            colorName: cr.colorName || '',
            quantities,
            total,
            rowValue,
          };
        });

        // Fallback — if no color rows extracted, keep existing
        const finalColorRows = colorRows.length > 0 ? colorRows : line.colorRows;

        const updated = {
          ...line,
          buyerPoNo: data.buyerPoNo || line.buyerPoNo,
          destination: data.destination || line.destination,
          sizePreset: presetId,
          sizes,
          sizePrices,
          colorRows: finalColorRows,
        };

        // Recalc totals
        const lineQty = finalColorRows.reduce((sum, r) => sum + (r.total || 0), 0);
        const lineTotal = finalColorRows.reduce((sum, r) => sum + (r.rowValue || 0), 0);
        return { ...updated, lineQty, lineTotal };
      })
    );
    setIsDirty(true);
  }, []);

  /**
   * Handle file upload for AI extraction on a specific order line.
   */
  const handleExtractFromFile = useCallback(async (lineKey, file) => {
    const styleNo = form.getFieldValue('styleNo');
    if (!styleNo?.trim()) {
      message.warning('Style No is required. Please enter a valid Costing ID first.');
      return false;
    }

    setExtractingLineKey(lineKey);
    try {
      const data = await extractOrderLine(file, styleNo.trim());

      if (!data.styleFound) {
        showLineMessage(lineKey, 'warning',
          `Style "${styleNo}" was not found in the uploaded document. ${data.notes || ''}`
        );
        setExtractingLineKey(null);
        return false;
      }

      // Try to find matching size preset
      const matchedPreset = findMatchingSizePreset(data.sizes);

      if (matchedPreset) {
        // Direct match — apply immediately
        applyExtractionToLine(lineKey, data, matchedPreset.id, matchedPreset.sizes);
        showLineMessage(lineKey, 'success',
          `Extracted successfully! Size preset "${matchedPreset.name}" matched.`
        );
      } else if (data.sizes?.length > 0) {
        // No matching preset — show quick-add modal
        setQuickAddSizes(data.sizes);
        setPendingExtraction({ lineKey, data });
        setQuickAddModalOpen(true);
      } else {
        // Extracted but no sizes found — apply what we have (buyerPoNo, colors without sizes)
        showLineMessage(lineKey, 'info',
          'Extracted buyer PO info. No size breakdown found in document.'
        );
        handleLineChange(lineKey, { buyerPoNo: data.buyerPoNo || '' });
      }
    } catch (err) {
      console.error('AI extraction failed:', err);
      showLineMessage(lineKey, 'error',
        'Failed to extract data from file. Please try again.'
      );
    } finally {
      setExtractingLineKey(null);
    }
    return false; // prevent Upload from auto-uploading
  }, [form, findMatchingSizePreset, applyExtractionToLine, handleLineChange, showLineMessage]);

  /**
   * Handle quick-add size preset success — apply pending extraction.
   */
  const handleQuickAddPresetSuccess = useCallback((newPreset) => {
    setQuickAddModalOpen(false);
    // Add the new preset to the list
    setSizePresetsList((prev) => [...prev, newPreset]);

    if (pendingExtraction) {
      const { lineKey, data } = pendingExtraction;
      applyExtractionToLine(lineKey, data, newPreset.id, newPreset.sizes);
      setPendingExtraction(null);
      message.success(
        `Size preset "${newPreset.name}" created and extraction applied.`
      );
    }
  }, [pendingExtraction, applyExtractionToLine]);

  // Computed totals
  const totalOrderQty = useMemo(
    () => orderLines.reduce((sum, l) => sum + (l.lineQty || 0), 0),
    [orderLines]
  );

  const totalOrderValue = useMemo(
    () => orderLines.reduce((sum, l) => sum + (l.lineTotal || 0), 0),
    [orderLines]
  );

  // Assortment summary — grouped by color (case-insensitive, Pantone-aware)
  const assortmentSummary = useMemo(() => {
    const getPantoneKey = (s) => {
      const fashion = s.match(/(\d{2}-\d{3,4})/);
      if (fashion) return fashion[1];
      const graphics = s.match(/(?:pantone|pms)\s+(\d{2,5})/i);
      return graphics ? `PMS-${graphics[1]}` : null;
    };
    const getColorKey = (name) => {
      const p = getPantoneKey(name.trim());
      return p || name.trim().toLowerCase();
    };
    const formatColorName = (name) =>
      name.trim().split(/\s+/).map((w) => {
        if (/^(TCX|TPX|TPG|TC|PMS|PANTONE)$/i.test(w)) return w.toUpperCase();
        if (/\d/.test(w)) return w.toUpperCase();
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      }).join(' ');

    const colorMap = new Map();
    orderLines.forEach((line) => {
      const buyerPoNo = line.buyerPoNo || 'Unspecified';
      const destination = line.destination || 'Unspecified';
      (line.colorRows || []).forEach((cr) => {
        const raw = cr.colorName || 'Unspecified';
        const key = getColorKey(raw);
        if (!colorMap.has(key)) {
          colorMap.set(key, { displayName: formatColorName(raw), poLines: [], totalQty: 0, totalValue: 0 });
        }
        const g = colorMap.get(key);
        g.poLines.push({ buyerPoNo, destination });
        g.totalQty += (cr.total || 0);
        g.totalValue += (cr.rowValue || 0);
      });
    });
    const rows = [];
    for (const [, group] of colorMap) {
      const avgPrice = group.totalQty > 0 ? group.totalValue / group.totalQty : 0;
      group.poLines.forEach((po, i) => {
        rows.push({
          key: `${group.displayName}_${i}`,
          colorName: group.displayName,
          buyerPoNo: po.buyerPoNo,
          destination: po.destination,
          totalQty: group.totalQty,
          avgPrice,
          totalValue: group.totalValue,
          _rowSpan: i === 0 ? group.poLines.length : 0,
        });
      });
    }
    return rows;
  }, [orderLines]);

  // ==================== COSTING ID LOOKUP ====================


  // Buyer, style, season, currency and the style's fabric description come from the costing. When a costing ID is
  // rejected or cannot be read they are cleared, so the form never saves one costing's ID with another's details.
  // A fabric description the user typed is theirs and is kept.
  const fabricIsAuto = () => {
    const current = form.getFieldValue('fabricDescription') || '';
    return !current.trim() || current === autoFabricRef.current;
  };

  const clearCostingFields = () => {
    verifiedCostingRef.current = null;
    const cleared = { buyerId: null, styleNo: '', garmentType: '', season: '', currency: '' };
    if (fabricIsAuto()) {
      cleared.fabricDescription = '';
      autoFabricRef.current = '';
    }
    form.setFieldsValue(cleared);
    setResolvedStyleId(null);
    setResolvedGarmentName('');
    setCostingAttachments([]);
    loadStyleImage(null);
  };

  const handleCostingIdBlur = async (eOrVal) => {
    const val = (typeof eOrVal === 'string' ? eOrVal : eOrVal?.target?.value)?.trim();
    if (!val) return;
    if (!COSTING_ID_PATTERN.test(val)) return; // incomplete pattern — don't call API
    // Already looked up (or the loaded order's own costing): leaving the field again changes nothing.
    if (val === verifiedCostingRef.current) return;
    setCostingLoading(true);
    try {
      const costing = await getCostSheetByCostingId(val);
      if (costing.status?.toUpperCase() !== 'APPROVED') {
        message.error('Costing is not approved. Only approved costings can be used for order creation.');
        clearCostingFields();
        return;
      }
      const formValues = {
        buyerId: costing.buyerId,
        styleNo: costing.styleNo || '',
        garmentType: costing.garmentName || '',
        season: costing.season || '',
        currency: costing.quoteCurrency || costing.currency || '',
      };
      // Store styleId and garmentName for order payload
      setResolvedStyleId(costing.styleId || null);
      setResolvedGarmentName(costing.garmentName || '');
      // Load style image
      loadStyleImage(costing.styleId || null);
      // Fetch fabric description from style master, unless the user wrote their own
      if (costing.styleId && fabricIsAuto()) {
        try {
          const style = await getStyleById(costing.styleId);
          formValues.fabricDescription = style.description || '';
          autoFabricRef.current = formValues.fabricDescription;
        } catch {
          // Style not found — leave fabric description empty for manual entry
        }
      }
      form.setFieldsValue(formValues);
      verifiedCostingRef.current = val;
      setCostingAttachments(Array.isArray(costing.attachments) ? costing.attachments : []);
      // Fetch buyer by ID to ensure shippingLocations are loaded for destination dropdown
      if (costing.buyerId) {
        try {
          const buyer = await getBuyerById(costing.buyerId);
          setBuyers((prev) => {
            const idx = prev.findIndex((b) => b.id === buyer.id);
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = buyer;
              return updated;
            }
            return [...prev, buyer];
          });
        } catch {
          // Buyers already loaded from initial fetch; destinations may still work
        }
      }
    } catch {
      // Error toast is shown by the global interceptor with backend message
      clearCostingFields();
    } finally {
      setCostingLoading(false);
    }
  };

  // ==================== VALIDATION ====================

  const validateForm = (isSubmit) => {
    const values = form.getFieldsValue();
    const costingVerified = (values.costingId || '').trim() === verifiedCostingRef.current;
    return orderValidationErrors({ ...values, components: formComponents, costingVerified }, orderLines, isSubmit);
  };

  // ==================== BUILD ORDER DATA ====================

  const buildOrderData = () => {
    const values = form.getFieldsValue();
    const buyer = buyerList.find((b) => b.id === values.buyerId);
    const orderDate = orderDateOf(existingOrder);

    const costingBlank = !values.costingId?.trim() || values.costingId.trim() === 'CST/';

    return {
      version: entityVersion,
      orderType: values.orderType || 'BULK',
      costingId: costingBlank ? null : values.costingId,
      buyerId: values.buyerId,
      buyerName: buyer?.name || '',
      orderDate: orderDate.format('YYYY-MM-DD'),
      styleId: resolvedStyleId,
      styleNo: values.styleNo,
      garmentName: resolvedGarmentName,
      garmentType: values.garmentType,
      season: values.season,
      fabricDescription: values.fabricDescription,
      material: values.material,
      component: values.component,
      components: values.component === 'Multiple' ? formComponents : [],
      currency: values.currency,
      paymentTermsId: typeof values.paymentTerms === 'number' ? values.paymentTerms : null,
      paymentTermsName: paymentTermsList.find((pt) => pt.id === values.paymentTerms)?.name || '',
      paymentDays: values.paymentDays,
      remarks: values.remarks,
      totalOrderQty,
      totalOrderValue,
      orderLines: orderLines.map((l, idx) => ({
        lineNo: idx + 1,
        buyerPoNo: l.buyerPoNo,
        destination: l.destination,
        dispatchDate: l.dispatchDate ? dayjs(l.dispatchDate).format('YYYY-MM-DD') : null,
        leadTime: l.dispatchDate ? dayjs(l.dispatchDate).diff(orderDate, 'day') : null,
        sizePresetId: l.sizePreset,
        sizePrices: l.sizePrices,
        colorRows: (l.colorRows || []).map((c, ci) => ({
          sortOrder: ci,
          colorName: c.colorName,
          quantities: c.quantities,
        })),
      })),
    };
  };

  // ==================== SAVE / SUBMIT ====================

  // A save's payload without its version, to tell whether the form changed since an unconfirmed save.
  const payloadKey = (data) => JSON.stringify({ ...data, version: undefined });

  // What the server says alongside a save (BOMs to review, EANs an edit dropped): shown, not dropped (owner,
  // 2026-12-02). A notification outlives the return to the list.
  const showSaveWarnings = (saved) => {
    if (saved?.warnings?.length) {
      notification.warning({ title: 'Order saved: please check', description: saved.warnings.join(' '), duration: 10 });
    }
  };

  const handleSaveDraft = async () => {
    if (isEdit && !isDirty) {
      message.warning('No changes detected.');
      return;
    }
    const errors = validateForm(false);
    if (errors.length > 0) {
      errors.forEach((e) => message.error(e));
      return;
    }
    setSavingDraft(true);
    try {
      const data = buildOrderData(ORDER_STATUS.DRAFT);
      // The record in hand decides create-vs-update: a Submit whose confirm failed has already created it.
      const unconfirmed = unconfirmedRef.current;
      const recordId = id ?? unconfirmed?.id;
      let saved;
      if (recordId) {
        saved = await updateOrder(recordId, unconfirmed ? { ...data, version: unconfirmed.version } : data);
        message.success(isEdit ? 'Order updated as draft' : 'Order saved as draft');
      } else {
        saved = await createOrder(data);
        message.success('Order saved as draft');
      }
      unconfirmedRef.current = null;
      showSaveWarnings(saved);
      if (saved?.version != null) setEntityVersion(saved.version);
      invalidateCache('sampleOrderNos');
      setIsDirty(false);
      clearDirty();
      navigate(listPath('/orders/list'));
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to save order');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmitOrder = () => {
    if (isEdit && !isDirty && orderStatus !== ORDER_STATUS.DRAFT) {
      message.warning('No changes detected.');
      return;
    }
    const errors = validateForm(true);
    if (errors.length > 0) {
      errors.forEach((e) => message.error(e));
      return;
    }
    modal.confirm({
      title: isReferredBack ? 'Resubmit Order' : 'Submit Order',
      content: isReferredBack
        ? 'Are you sure you want to resubmit this order? It will be confirmed again.'
        : 'Are you sure you want to submit this order? Once submitted, it will be confirmed and can only be edited after being referred back.',
      okText: isReferredBack ? 'Resubmit' : 'Submit',
      okType: 'primary',
      cancelText: 'Cancel',
      onOk: async () => {
        setSubmitting(true);
        let target = null;
        try {
          const data = buildOrderData(ORDER_STATUS.DRAFT);
          const unconfirmed = unconfirmedRef.current;
          if (unconfirmed && unconfirmed.payload === payloadKey(data)) {
            // Saved by the last attempt and unchanged since: only the confirm is retried.
            target = unconfirmed;
          } else {
            const recordId = id ?? unconfirmed?.id;
            const savedOrder = recordId
              ? await updateOrder(recordId, unconfirmed ? { ...data, version: unconfirmed.version } : data)
              : await createOrder(data);
            showSaveWarnings(savedOrder);
            if (savedOrder?.version != null) setEntityVersion(savedOrder.version);
            invalidateCache('sampleOrderNos');
            target = { id: savedOrder.id, version: savedOrder.version, orderNo: savedOrder.orderNo, payload: payloadKey(data) };
          }
          await changeOrderStatus(target.id, ORDER_STATUS.CONFIRMED, null, target.version);
          unconfirmedRef.current = null;
          message.success(isReferredBack ? 'Order resubmitted and confirmed' : 'Order submitted and confirmed');
          setIsDirty(false);
          clearDirty();
          navigate(listPath('/orders/list'));
        } catch (e) {
          if (target) {
            // The order is saved; only the confirm failed. Keep it, so a retry confirms this order.
            unconfirmedRef.current = target;
            message.warning(`${target.orderNo || 'The order'} is saved but not confirmed. Submit again to confirm it.`);
          } else {
            toastUnlessHandled(message, e, 'Failed to submit order');
          }
        } finally {
          setSubmitting(false);
        }
      },
    });
  };

  // Panel header for each line
  const getLineHeader = (line, idx) => {
    const hasIdentity = line.buyerPoNo || line.destination;
    const label = hasIdentity
      ? [line.buyerPoNo, line.destination].filter(Boolean).join(' → ')
      : 'New Assortment';
    const destShort =
      label.length > 60 ? `${label.substring(0, 60)}...` : label;
    return (
      <Space wrap>
        <Tag color="blue">#{idx + 1}</Tag>
        <Text strong>{destShort}</Text>
        <Text type="secondary">|</Text>
        <Text>Qty: {(line.lineQty || 0).toLocaleString('en-IN')}</Text>
        <Text type="secondary">|</Text>
        <Text style={{ color: 'var(--success-color, #10b981)' }}>
          {getCurrencySymbol(formCurrency)}{' '}
          {(line.lineTotal || 0).toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </Text>
      </Space>
    );
  };

  // ==================== RENDER ====================

  if (pageLoading) {
    return (
      <div className="animate-fade-in-up">
        <div className="page-header" style={{ position: 'sticky', top: 64, zIndex: 10 }}>
          <Space>
            <Skeleton.Button active size="small" style={{ width: 32, height: 32 }} />
            <Skeleton.Input active style={{ width: 180 }} />
          </Space>
          <Space>
            <Skeleton.Button active style={{ width: 120 }} />
            <Skeleton.Button active style={{ width: 120 }} />
          </Space>
        </div>
        <Card style={{ marginBottom: 16 }}>
          <Row gutter={[24, 16]}>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Col xs={24} md={8} key={i}>
                <Skeleton.Input active size="small" style={{ width: 80, marginBottom: 8 }} block={false} />
                <Skeleton.Input active block />
              </Col>
            ))}
          </Row>
        </Card>
        <Card>
          <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
      </div>
    );
  }

  return (
    <div className="animate-fade-in-up">
      {/* Page Header */}
      <PageHeader
        title={isEdit ? 'Edit Order' : 'Create New Order'}
        backPath="/orders/list"
        status={existingOrder && (
          <StatusTag status={orderStatus} config={ORDER_STATUS_CONFIG} getLabel={getStatusLabel} />
        )}
        style={{ position: 'sticky', top: 64, zIndex: 10 }}
      >
        {canSaveAsDraft && !isReferredBack && (
          <ActionButton
            action="save"
            variant="draft"
            text="Save as Draft"
            onClick={handleSaveDraft}
            loading={savingDraft}
            disabled={submitting}
          />
        )}
        {canSubmit && !isReferredBack && (
          <ActionButton
            action="save"
            text="Submit Order"
            onClick={handleSubmitOrder}
            loading={submitting}
            disabled={savingDraft}
          />
        )}
        {canSubmit && isReferredBack && (
          <ActionButton
            action="save"
            text="Resubmit Order"
            onClick={handleSubmitOrder}
            loading={submitting}
            disabled={savingDraft}
          />
        )}
      </PageHeader>

      {/* Referred Back Reason */}
      {isReferredBack && existingOrder?.referBackReason && (
        <Card
          size="small"
          style={{ marginBottom: 16, borderColor: 'var(--warning-color)', backgroundColor: 'var(--accent-light)' }}
        >
          <Text strong style={{ color: 'var(--warning-color)' }}>Refer Back Reason: </Text>
          <Text>{existingOrder.referBackReason}</Text>
        </Card>
      )}

      {/* Component Details Dialog */}
      <ComponentDialog
        open={componentModalVisible}
        components={formComponents}
        onSave={(saved) => {
          setFormComponents(saved);
          setComponentModalVisible(false);
          // The components are not form fields, so the form's own change tracking does not see them
          setIsDirty(true);
        }}
        onCancel={() => {
          setComponentModalVisible(false);
          // Revert to Single if nothing was saved
          if (formComponents.length === 0) {
            form.setFieldValue('component', 'Single');
          }
        }}
      />

      {/* Quick-Add Size Preset Modal (for AI extraction with unmatched sizes) */}
      <QuickAddSizePresetModal
        open={quickAddModalOpen}
        sizes={quickAddSizes}
        onSuccess={handleQuickAddPresetSuccess}
        onCancel={() => {
          setQuickAddModalOpen(false);
          setPendingExtraction(null);
          setQuickAddSizes([]);
        }}
      />

      <Form
        form={form}
        layout="vertical"
        initialValues={{
          orderDate: dayjs(),
          costingId: 'CST/',
          orderType: 'BULK',
        }}
        onValuesChange={() => setIsDirty(true)}
      >
        {/* ==================== ORDER DETAILS ==================== */}
        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 16 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
          <Title level={5} style={{ marginBottom: 16 }}>Order Details</Title>

          {/* Row 1: Order Type, Costing ID, Order No, Buyer, Style No, Garment Type, Season */}
          <Row gutter={16}>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item
                name="orderType"
                label="Order Type"
                tooltip="Sample orders (15–30 pcs for buyer approval) can skip costing; cutting is handled manually. Locked once the order leaves Draft."
              >
                <Segmented
                  options={[
                    { label: 'Bulk', value: 'BULK' },
                    { label: 'Sample', value: 'SAMPLE' },
                  ]}
                  disabled={isEdit && existingOrder?.status !== ORDER_STATUS.DRAFT}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item
                name="costingId"
                label={isSample ? 'Costing ID (optional)' : 'Costing ID'}
                rules={[{ required: !isSample, message: 'Enter costing ID' }]}
                normalize={(val, prevVal) => formatCostingId(val || '', prevVal || '')}
              >
                <Input
                  placeholder="CST/25-26/1001"
                  inputMode="numeric"
                  onKeyDown={(e) => formattedIdKeyDown(e, 'CST/')}
                  onBlur={handleCostingIdBlur}
                  onPressEnter={(e) => { e.target.blur(); }}
                  suffix={
                    costingLoading
                      ? <LoadingOutlined spin />
                      : !isEdit && (
                        <RecentSuggestionsButton
                          items={recentCostingItems}
                          onSelect={(val) => { form.setFieldValue('costingId', val); handleCostingIdBlur(val); }}
                        />
                      )
                  }
                />
              </Form.Item>
            </Col>
            {isEdit && (
              <Col xs={24} sm={12} md={8} lg={4}>
                <Form.Item label="Order No">
                  <Input name="orderNo"
                    value={existingOrder?.orderNo || ''}
                    disabled
                    style={{ backgroundColor: 'var(--bg-tertiary)' }}
                  />
                </Form.Item>
              </Col>
            )}
            {/* buyerId: hidden (set from costing lookup) for bulk; direct select for samples */}
            {!isSample && <Form.Item name="buyerId" hidden noStyle><Input /></Form.Item>}
            <Col xs={24} sm={12} md={8} lg={4}>
              {isSample ? (
                <Form.Item
                  name="buyerId"
                  label="Buyer"
                  rules={[{ required: true, message: 'Select buyer' }]}
                >
                  <Select
                    showSearch
                    optionFilterProp="label"
                    placeholder="Select buyer"
                    loading={buyersLoading}
                    options={buyerList.map((b) => ({ value: b.id, label: b.name }))}
                  />
                </Form.Item>
              ) : (
                <Form.Item label="Buyer">
                  <Input name="buyer"
                    value={buyerList.find((b) => b.id === watchedBuyerId)?.name || ''}
                    placeholder="Populated from costing"
                    disabled
                    style={{ backgroundColor: 'var(--bg-tertiary)' }}
                  />
                </Form.Item>
              )}
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item name="styleNo" label="Style No">
                <Input
                  placeholder={isSample ? 'Enter style no' : 'Populated from costing'}
                  disabled={!isSample}
                  style={!isSample ? { backgroundColor: 'var(--bg-tertiary)' } : undefined}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item name="garmentType" label="Garment Type">
                <Input
                  placeholder={isSample ? 'e.g. Polo Shirt' : 'Populated from costing'}
                  disabled={!isSample}
                  style={!isSample ? { backgroundColor: 'var(--bg-tertiary)' } : undefined}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item name="season" label="Season">
                <Input
                  placeholder={isSample ? 'e.g. SS27' : 'Populated from costing'}
                  disabled={!isSample}
                  style={!isSample ? { backgroundColor: 'var(--bg-tertiary)' } : undefined}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Row 2: Material + Component + Currency + Order Date + Payment Terms + Payment Days */}
          <Row gutter={16}>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item
                name="material"
                label="Material"
                rules={[{ required: true, message: 'Select material type' }]}
              >
                <Select
                  placeholder="Select"
                  options={[
                    { value: 'Knit', label: 'Knit' },
                    { value: 'Woven', label: 'Woven' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item
                name="component"
                label="Component"
                rules={[{ required: true, message: 'Select component type' }]}
              >
                <Select
                  placeholder="Select"
                  options={COMPONENT_OPTIONS}
                  onChange={(val) => {
                    if (val === 'Multiple') {
                      setComponentModalVisible(true);
                    } else {
                      setFormComponents([]);
                    }
                  }}
                />
              </Form.Item>
              {formComponents.length > 0 && (
                <div style={{ marginTop: -16, marginBottom: 8 }}>
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, fontSize: 12 }}
                    onClick={() => setComponentModalVisible(true)}
                  >
                    {formComponents.length} components · Edit
                  </Button>
                </div>
              )}
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item name="currency" label="Currency">
                <Input
                  placeholder={isSample ? 'e.g. USD' : 'Populated from costing'}
                  disabled={!isSample}
                  style={!isSample ? { backgroundColor: 'var(--bg-tertiary)' } : undefined}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item label="Order Date">
                <DatePicker
                  value={orderDateOf(existingOrder)}
                  disabled
                  style={{ width: '100%', backgroundColor: 'var(--bg-tertiary)' }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item
                name="paymentTerms"
                label="Payment Terms"
                rules={[{ required: true, message: 'Select payment terms' }]}
              >
                <Select
                  placeholder="Select"
                  loading={paymentTermsLoading}
                  options={paymentTermsList.map((pt) => ({ value: pt.id, label: pt.name }))}
                  onChange={(value) => {
                    const selected = paymentTermsList.find((pt) => pt.id === value);
                    if (selected?.paymentDays != null) {
                      form.setFieldValue('paymentDays', selected.paymentDays);
                    }
                  }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8} lg={4}>
              <Form.Item
                name="paymentDays"
                label="Payment Days"
                rules={[
                  { required: true, message: 'Enter payment days' },
                  { type: 'number', min: 1, message: 'Must be at least 1 day' },
                ]}
              >
                <InputNumber
                  style={{ width: '100%', height: 40, lineHeight: '30px' }}
                  min={1}
                  controls={false}
                  placeholder="e.g. 60"
                  {...integerInputProps}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Row 3: Fabric Description + Remarks */}
          <Row gutter={16}>
            <Col xs={24} sm={24} md={12} lg={12}>
              <Form.Item
                name="fabricDescription"
                label="Fabric Description"
                rules={[{ required: true, message: 'Enter fabric description' }]}
              >
                <TextArea rows={1} placeholder="e.g. 100% Cotton Single Jersey" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={24} md={12} lg={12}>
              <Form.Item name="remarks" label="Remarks">
                <TextArea rows={1} placeholder="Notes or special instructions" />
              </Form.Item>
            </Col>
          </Row>

          </div>
          {/* Style Image — fixed sidebar (view-only) */}
          {resolvedStyleId && (
            <div style={{
              flexShrink: 0,
              width: 130,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              paddingTop: 4,
            }}>
              <Typography.Text type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>Style Image</Typography.Text>
              {styleImageLoading ? (
                <Skeleton.Image active style={{ width: 110, height: 110 }} />
              ) : styleImageUrl ? (
                <Image
                  src={styleImageUrl}
                  alt="Style"
                  width={110}
                  height={110}
                  style={{
                    objectFit: 'cover',
                    borderRadius: 8,
                    border: '1px solid var(--border-color, #e5e7eb)',
                  }}
                />
              ) : (
                <div style={{
                  width: 110,
                  height: 110,
                  borderRadius: 8,
                  border: '1px dashed var(--border-color, #d9d9d9)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  background: 'var(--bg-tertiary)',
                }}>
                  <Typography.Text type="secondary" style={{ fontSize: 11, lineHeight: 1.3 }}>No style<br />image</Typography.Text>
                </div>
              )}
            </div>
          )}
          </div>

          {/* Order Summary */}
          <Row gutter={16} style={{ marginTop: 4 }}>
            <Col xs={12} sm={8} md={6} lg={4}>
              <Card
                size="small"
                style={{ borderRadius: 8, background: 'var(--bg-tertiary, #fafafa)', borderLeft: '3px solid var(--primary-color)' }}
                styles={{ body: { padding: '12px 16px' } }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-secondary, #8c8c8c)', marginBottom: 4 }}>Order Qty</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--primary-color)' }}>{totalOrderQty.toLocaleString('en-IN')}</div>
              </Card>
            </Col>
            <Col xs={12} sm={8} md={6} lg={4}>
              <Card
                size="small"
                style={{ borderRadius: 8, background: 'var(--bg-tertiary, #fafafa)', borderLeft: '3px solid #10b981' }}
                styles={{ body: { padding: '12px 16px' } }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-secondary, #8c8c8c)', marginBottom: 4 }}>Total Order Value</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981' }}>
                  {getCurrencySymbol(formCurrency)} {totalOrderValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </Card>
            </Col>
          </Row>

          {/* Documents from Costing */}
          {costingAttachments.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                Documents from Costing ({costingAttachments.length})
              </Text>
              <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}>
                {costingAttachments.map((att) => (
                  <CostingAttachmentCard key={att.id} attachment={att} />
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* ==================== ORDER LINES ==================== */}
        <Card
          style={{
            marginBottom: 16,
            ...(!watchedStyleNo?.trim() ? { opacity: 0.5, pointerEvents: 'none' } : {}),
          }}
        >
          {!watchedStyleNo?.trim() && (
            <Alert
              type="info"
              showIcon
              title="Enter a valid Costing ID above to enable order lines"
              style={{ marginBottom: 16 }}
            />
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 16,
            }}
          >
            <Title level={5} style={{ margin: 0 }}>
              Order Lines ({orderLines.length})
            </Title>
            <Button type="dashed" icon={<PlusOutlined />} onClick={handleAddLine} disabled={!watchedStyleNo?.trim()}>
              Add Order Line
            </Button>
          </div>

          <Collapse
            activeKey={activeKeys}
            onChange={setActiveKeys}
            expandIcon={({ isActive }) => <CaretRightOutlined rotate={isActive ? 90 : 0} />}
            style={{ overflow: 'hidden' }}
            items={orderLines.map((line, idx) => ({
              key: line.key,
              label: getLineHeader(line, idx),
              extra: orderLines.length > 1 && (
                <Popconfirm
                  title="Remove this order line?"
                  onConfirm={(e) => {
                    e?.stopPropagation?.();
                    handleRemoveLine(line.key);
                  }}
                  onCancel={(e) => e?.stopPropagation?.()}
                  okText="Yes"
                  cancelText="No"
                >
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Popconfirm>
              ),
              children: (
                <div>
                  {/* ── Section 1: Line Details ── */}
                  <Row gutter={12}>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        label={<span>Buyer PO No <span style={{ color: 'var(--error-color)' }}>*</span></span>}
                        style={{ marginBottom: 12 }}
                      >
                        <Input name="buyerPoNumber"
                          placeholder="Buyer PO Number"
                          value={line.buyerPoNo}
                          onChange={(e) => handleLineChange(line.key, { buyerPoNo: e.target.value })}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        label={<span>Destination <span style={{ color: 'var(--error-color)' }}>*</span></span>}
                        style={{ marginBottom: 12 }}
                      >
                        <Select
                          placeholder={buyerDestinations.length > 0 ? 'Select destination' : 'Select a buyer first'}
                          showSearch
                          value={line.destination || undefined}
                          options={buyerDestinations}
                          disabled={buyerDestinations.length === 0}
                          filterOption={(input, option) => option.label.toLowerCase().includes(input.toLowerCase())}
                          onChange={(v) => handleLineChange(line.key, { destination: v })}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        label={<span>Dispatch Date <span style={{ color: 'var(--error-color)' }}>*</span></span>}
                        style={{ marginBottom: 12 }}
                      >
                        <DatePicker
                          style={{ width: '100%' }}
                          value={line.dispatchDate}
                          disabledDate={(current) => current && current <= dayjs().endOf('day')}
                          onChange={(v) => handleLineChange(line.key, { dispatchDate: v })}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item label="Lead Time" style={{ marginBottom: 12 }}>
                        <Input name="leadTime"
                          disabled
                          style={{ backgroundColor: 'var(--bg-tertiary)', cursor: 'not-allowed', pointerEvents: 'auto' }}
                          prefix={<ClockCircleOutlined />}
                          value={(() => {
                            if (!line.dispatchDate) return '';
                            const base = orderDateOf(existingOrder);
                            return `${dayjs(line.dispatchDate).diff(base, 'day')} days`;
                          })()}
                          placeholder="—"
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  {/* ── Section 2: Components (Multiple only) ── */}
                  {formComponents.length > 0 && (
                    <div
                      style={{
                        marginTop: 4,
                        marginBottom: 12,
                        padding: '10px 14px',
                        borderRadius: 10,
                        border: '1px solid var(--border-color, #e5e7eb)',
                        background: 'var(--bg-secondary, #f8fafc)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <Space size={6}>
                          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                            Components
                          </Text>
                          <Tag style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 5px', borderRadius: 10 }}>
                            {formComponents.length}
                          </Tag>
                        </Space>
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          style={{ padding: 0, fontSize: 12, height: 'auto' }}
                          onClick={() => setComponentModalVisible(true)}
                        >
                          Edit
                        </Button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {formComponents.map((comp) => (
                          <div
                            key={comp.key}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 12px',
                              border: '1px solid var(--primary-color, #6366f1)',
                              borderRadius: 20,
                              background: 'var(--primary-light, rgba(99, 102, 241, 0.06))',
                            }}
                          >
                            <Text style={{ fontSize: 12, color: 'var(--primary-color, #6366f1)' }}>{comp.name}</Text>
                            <Tag
                              color="blue"
                              style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 6px', borderRadius: 10 }}
                            >
                              ×{comp.qtyPerSet || 1}
                            </Tag>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ── Section 3: Size & Color Matrix ── */}
                  <div
                    style={{
                      marginTop: formComponents.length > 0 ? 0 : 4,
                      padding: '12px 14px',
                      borderRadius: 10,
                      border: '1px solid var(--border-color, #e5e7eb)',
                      background: 'var(--card-bg, #fff)',
                    }}
                  >
                    {/* AI Extract bar */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        marginBottom: 14,
                        padding: '8px 12px',
                        background: 'var(--primary-light, rgba(99, 102, 241, 0.06))',
                        borderRadius: 8,
                        border: '1px dashed var(--primary-color, #6366f1)',
                      }}
                    >
                      <Space size={8} wrap>
                        <RobotOutlined style={{ fontSize: 16, color: 'var(--primary-color, #6366f1)' }} />
                        <Text style={{ fontSize: 13, color: 'var(--primary-color, #6366f1)', fontWeight: 500 }}>
                          Auto-fill from Buyer PO
                        </Text>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          Upload to extract sizes, colors, quantities & prices
                        </Text>
                      </Space>
                      <Upload
                        accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.csv"
                        showUploadList={false}
                        beforeUpload={(file) => {
                          handleExtractFromFile(line.key, file);
                          return false;
                        }}
                        disabled={extractingLineKey != null || !watchedStyleNo?.trim()}
                      >
                        <Tooltip title={!watchedStyleNo?.trim() ? 'Enter a valid Costing ID first' : undefined}>
                          <Button
                            icon={extractingLineKey === line.key ? <LoadingOutlined spin /> : <UploadOutlined />}
                            loading={extractingLineKey === line.key}
                            type="primary"
                            size="small"
                            disabled={extractingLineKey != null || !watchedStyleNo?.trim()}
                          >
                            {extractingLineKey === line.key ? 'Extracting...' : 'Upload & Extract'}
                          </Button>
                        </Tooltip>
                      </Upload>
                    </div>

                    {/* Inline extraction message */}
                    {lineExtractionMsg[line.key] && (
                      <div
                        style={{
                          marginBottom: 12,
                          opacity: lineExtractionMsg[line.key].fading ? 0 : 1,
                          maxHeight: lineExtractionMsg[line.key].fading ? 0 : 200,
                          overflow: 'hidden',
                          transition: 'opacity 0.4s ease-out, max-height 0.4s ease-out, margin 0.4s ease-out',
                          ...(lineExtractionMsg[line.key].fading ? { marginBottom: 0 } : {}),
                        }}
                      >
                        <Alert
                          type={lineExtractionMsg[line.key].type}
                          title={lineExtractionMsg[line.key].text}
                          showIcon
                          closable
                          onClose={() => dismissLineMessage(line.key)}
                        />
                      </div>
                    )}

                    {/* Size Breakdown */}
                    <SizeBreakdownTable
                      line={line}
                      currency={formCurrency}
                      onLineChange={(changes) => handleLineChange(line.key, changes)}
                      sizePresets={sizePresetsList}
                    />
                  </div>
                </div>
              ),
            }))}
          />
        </Card>

        {/* ==================== ORDER SUMMARY ==================== */}
        <Card>
          <Title level={5} style={{ marginBottom: 16 }}>Order Summary</Title>

          {assortmentSummary.length > 0 ? (
            <Table
              dataSource={assortmentSummary}
              rowKey="key"
              pagination={false}
              size="small"
              bordered
              columns={[
                {
                  title: 'Color',
                  dataIndex: 'colorName',
                  key: 'colorName',
                  width: 180,
                  align: 'center',
                  onCell: (record) => ({ rowSpan: record._rowSpan, style: { verticalAlign: 'middle' } }),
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
                  onCell: (record) => ({ rowSpan: record._rowSpan, style: { verticalAlign: 'middle' } }),
                  render: (v) => <Text strong style={{ fontSize: 13 }}>{v.toLocaleString('en-IN')}</Text>,
                },
                {
                  title: 'Avg Price',
                  dataIndex: 'avgPrice',
                  key: 'avgPrice',
                  width: 110,
                  align: 'center',
                  onCell: (record) => ({ rowSpan: record._rowSpan, style: { verticalAlign: 'middle' } }),
                  render: (v) => (
                    <Text style={{ fontSize: 12 }}>{`${getCurrencySymbol(formCurrency)} ${v.toFixed(2)}`}</Text>
                  ),
                },
                {
                  title: 'Total Value',
                  dataIndex: 'totalValue',
                  key: 'totalValue',
                  width: 140,
                  align: 'center',
                  onCell: (record) => ({ rowSpan: record._rowSpan, style: { verticalAlign: 'middle' } }),
                  render: (v) => (
                    <Text strong style={{ color: 'var(--success-color, #10b981)', fontSize: 13 }}>
                      {`${getCurrencySymbol(formCurrency)} ${v.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`}
                    </Text>
                  ),
                },
              ]}
              summary={() => (
                <Table.Summary fixed>
                  <Table.Summary.Row
                    style={{ background: 'var(--bg-secondary, #f8fafc)', fontWeight: 600 }}
                  >
                    <Table.Summary.Cell index={0} colSpan={2}>
                      <Text strong>Grand Total</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="center">
                      <Text strong style={{ fontSize: 15 }}>
                        {totalOrderQty.toLocaleString('en-IN')}
                      </Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="center">
                      <Text type="secondary">—</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="center">
                      <Text
                        strong
                        style={{ color: 'var(--success-color, #10b981)', fontSize: 15 }}
                      >
                        {getCurrencySymbol(formCurrency)}{' '}
                        {totalOrderValue.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          ) : (
            <div
              style={{
                textAlign: 'center',
                padding: '32px 0',
                color: '#bbb',
                fontSize: 13,
              }}
            >
              Add order lines to see summary
            </div>
          )}
        </Card>
      </Form>

      <FloatButton.BackTop
        visibilityHeight={300}
        tooltip="Back to top"
        style={{ right: 24, bottom: 24 }}
      />
    </div>
  );
};

export default OrderForm;
