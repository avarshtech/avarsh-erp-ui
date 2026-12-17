/**
 * ConsumptionCalcModal
 *
 * AI-powered fabric consumption calculator from measurement chart + optional techpack.
 *
 * Formulas (applied by backend Gemini AI):
 *   Knits: L × W × NOP × GSM / 10000 per panel → grams → kg (with waste factor)
 *   Woven: panel area / fabric_width / marker_efficiency → meters (with wastage)
 *
 * Apply options:
 *   "Use this value"    → sets consumption on the current fabric row for that specific size
 *   "Apply average"     → sets average consumption on the current fabric row
 */
import { useState, useCallback, useMemo } from 'react';
import {
  App, Modal, Upload, Button, Spin, Alert, Tag, Table, Typography,
  Space, Row, Col, Divider, Statistic, Tooltip,
} from 'antd';
import {
  ThunderboltOutlined, FileImageOutlined, FileTextOutlined,
  CheckCircleOutlined, CalculatorOutlined,
} from '@ant-design/icons';
import { calculateConsumption } from '../../services/costing/costingService';
import { toastUnlessHandled } from '../../utils/apiError';

const { Text, Paragraph } = Typography;

// Session cache so re-calculating the SAME chart/techpack returns the SAME AI
// result instead of a fresh (and slightly different) AI run (CR C-8).
const consumptionCache = new Map();
const fileKey = (f) => (f ? `${f.name}|${f.size}|${f.lastModified}` : '');

export default function ConsumptionCalcModal({ open, onClose, onApply, onOpenKnitsCalc, fabricRow }) {
  const { message } = App.useApp();
  const [step, setStep]               = useState('upload');
  const [loading, setLoading]         = useState(false);
  const [result, setResult]           = useState(null);
  const [measurementFile, setMeasurementFile] = useState(null);
  const [techpackFile, setTechpackFile]       = useState(null);

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleCalculate = async () => {
    if (!measurementFile) {
      message.warning('Please upload the size spec / measurement chart');
      return;
    }
    // Return the cached result for an identical file pair (deterministic — CR C-8)
    const cacheKey = `${fileKey(measurementFile)}::${fileKey(techpackFile)}`;
    if (consumptionCache.has(cacheKey)) {
      setResult(consumptionCache.get(cacheKey));
      setStep('result');
      return;
    }
    setLoading(true);
    try {
      const data = await calculateConsumption(measurementFile, techpackFile);
      consumptionCache.set(cacheKey, data);
      setResult(data);
      setStep('result');
    } catch (e) {
      toastUnlessHandled(message, e, 'AI calculation failed. Ensure the measurement chart is clearly readable.');
    } finally {
      setLoading(false);
    }
  };

  /** Apply a single specific size's consumption to the parent fabric row */
  const handleApplyValue = useCallback((size, value) => {
    onApply({ splitBySizes: false, consumption: value, uom: result.uom });
    onClose();
  }, [onApply, onClose, result]);

  /** Apply the average across all sizes to the parent fabric row */
  const handleApplyAverage = () => {
    const values = Object.values(result.consumptionPerSize || {});
    if (!values.length) return;
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    onApply({ splitBySizes: false, consumption: Math.round(avg * 10000) / 10000, uom: result.uom });
    handleClose();
  };

  /** Apply the lining fabric's average consumption (CR C-9) */
  const handleApplyLiningAverage = () => {
    const values = Object.values(result.liningConsumptionPerSize || {});
    if (!values.length) return;
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    onApply({ splitBySizes: false, consumption: Math.round(avg * 10000) / 10000, uom: result.uom });
    handleClose();
  };

  const handleClose = () => {
    onClose();
  };

  const handleAfterClose = () => {
    setStep('upload');
    setResult(null);
    setMeasurementFile(null);
    setTechpackFile(null);
  };

  // ── Derived values ───────────────────────────────────────────────────────────

  const sizeEntries = Object.entries(result?.consumptionPerSize || {});
  const sizeData    = sizeEntries.map(([size, value]) => ({ key: size, size, value }));
  const sizeValues  = sizeEntries.map(([, v]) => v);
  const avg         = sizeValues.length
    ? (sizeValues.reduce((a, b) => a + b, 0) / sizeValues.length).toFixed(4)
    : '—';
  const minVal = sizeValues.length ? Math.min(...sizeValues).toFixed(4) : '—';
  const maxVal = sizeValues.length ? Math.max(...sizeValues).toFixed(4) : '—';

  // Distinct lining fabric consumption (CR C-9)
  const liningEntries = Object.entries(result?.liningConsumptionPerSize || {});
  const liningAvg = liningEntries.length
    ? (liningEntries.reduce((a, [, v]) => a + v, 0) / liningEntries.length).toFixed(4)
    : null;

  // ── Per-size table ───────────────────────────────────────────────────────────

  const isKnits = result?.classification === 'Knits';

  const sizeColumns = useMemo(() => [
    {
      title: 'Size',
      dataIndex: 'size',
      width: 80,
      render: (v) => <Tag style={{ fontWeight: 600, margin: 0 }}>{v}</Tag>,
    },
    {
      title: `Consumption (${result?.uom || ''})`,
      dataIndex: 'value',
      width: 160,
      render: (v) => (
        <Text strong style={{ fontFamily: 'monospace', fontSize: 13 }}>
          {Number(v).toFixed(4)}
        </Text>
      ),
    },
    {
      title: 'Action',
      width: 120,
      align: 'center',
      render: (_, r) => (
        <Button
          size="small"
          type="link"
          icon={<CheckCircleOutlined />}
          onClick={() => handleApplyValue(r.size, r.value)}
          style={{ fontSize: 12 }}
        >
          Use this
        </Button>
      ),
    },
    // For Knits: allow opening the manual parts calculator pre-filled with AI data
    ...(isKnits && onOpenKnitsCalc ? [{
      title: '',
      width: 150,
      render: (_, r) => (
        <Tooltip title="Pre-fill the Knits Parts Calculator with AI values for this size — review & adjust before applying">
          <Button
            size="small"
            icon={<CalculatorOutlined />}
            onClick={() => onOpenKnitsCalc(result.parts, result.gsm, r.size)}
          >
            Verify in Calculator
          </Button>
        </Tooltip>
      ),
    }] : []),
  ], [result, isKnits, onOpenKnitsCalc, handleApplyValue]);

  // ── Parts breakdown columns (first 6 sizes shown) ───────────────────────────

  const partsData  = (result?.parts || []).map((p, i) => ({ ...p, key: i }));
  const partsColumns = useMemo(() => [
    {
      title: 'Panel / Part',
      dataIndex: 'partName',
      ellipsis: true,
    },
    {
      title: 'Pcs',
      dataIndex: 'numberOfPieces',
      width: 45,
    },
    ...(result?.sizes || []).slice(0, 6).map((s) => ({
      title: s,
      width: 70,
      render: (_, r) => (
        <Text style={{ fontFamily: 'monospace', fontSize: 11 }}>
          {r.contributionPerSize?.[s] != null ? Number(r.contributionPerSize[s]).toFixed(3) : '—'}
        </Text>
      ),
    })),
  ], [result]);

  // The row every Apply button writes into: the one the calculator was opened from. Shown on
  // both steps, so a lining figure is not applied to the shell row by mistake.
  const rowAlert = fabricRow && (
    <Alert
      type="info" showIcon style={{ marginBottom: 16 }}
      title={
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Text strong style={{ fontSize: 13 }}>Fabric row:</Text>
          <Text style={{ fontSize: 13 }}>{fabricRow.fabricType || fabricRow.description || '—'}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>·</Text>
          <Tag color={fabricRow.classification ? 'blue' : 'default'} style={{ margin: 0, fontSize: 11 }}>
            {fabricRow.classification || 'Classification unknown'}
          </Tag>
        </span>
      }
    />
  );

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      afterClose={handleAfterClose}
      title={
        <Space>
          <ThunderboltOutlined style={{ color: 'var(--warning-color)' }} />
          AI Fabric Consumption Calculator
        </Space>
      }
      width={780}
      centered
      styles={{ body: { maxHeight: '72vh', overflowY: 'auto', overflowX: 'hidden', padding: '20px 24px' } }}
      footer={
        step === 'result' ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button onClick={() => setStep('upload')}>Upload Different Files</Button>
            <Space>
              <Button onClick={handleClose}>Cancel</Button>
              <Button type="primary" icon={<ThunderboltOutlined />} onClick={handleApplyAverage}>
                Apply average to this row ({avg} {result?.uom})
              </Button>
            </Space>
          </div>
        ) : null
      }
      destroyOnHidden
    >

      {/* ── Step 1: Upload ──────────────────────────────────────────── */}
      {step === 'upload' && (
        <Spin spinning={loading} tip="AI is reading measurements and calculating consumption…">
          {rowAlert}
          <Row gutter={16} style={{ marginBottom: 16 }}>
            {/* Measurement chart — required */}
            <Col span={12}>
              <Text strong style={{ fontSize: 13 }}>
                Size Spec / Measurement Chart <Text type="danger">*</Text>
              </Text>
              <Text type="secondary" style={{ display: 'block', fontSize: 11, marginBottom: 6 }}>
                The table of sizes with body measurements — PNG, JPG or PDF
              </Text>
              <Upload
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                multiple={false}
                beforeUpload={(f) => { setMeasurementFile(f); return false; }}
                showUploadList={false}
                style={{ display: 'block' }}
              >
                <div style={{
                  border: '1px dashed var(--border-color, #d9d9d9)',
                  borderRadius: 8,
                  padding: '24px 16px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: 'var(--bg-secondary, #fafafa)',
                  transition: 'border-color 0.2s',
                }}>
                  <FileImageOutlined
                    style={{ fontSize: 26, color: measurementFile ? 'var(--success-color)' : 'var(--primary-color)' }}
                  />
                  <p style={{ fontSize: 12, margin: '6px 0 2px' }}>
                    {measurementFile
                      ? <Text style={{ color: 'var(--success-color)' }}>✓ {measurementFile.name}</Text>
                      : 'Click or drag size spec chart here'
                    }
                  </p>
                  <p style={{ fontSize: 11, color: '#8c8c8c', margin: 0 }}>
                    PNG / JPG / PDF accepted
                  </p>
                </div>
              </Upload>
            </Col>

            {/* Techpack — optional */}
            <Col span={12}>
              <Text strong style={{ fontSize: 13 }}>Techpack PDF <Text type="secondary">(optional)</Text></Text>
              <Text type="secondary" style={{ display: 'block', fontSize: 11, marginBottom: 6 }}>
                GSM, Woven/Knits classification, panel info
              </Text>
              <Upload
                accept=".pdf"
                multiple={false}
                beforeUpload={(f) => { setTechpackFile(f); return false; }}
                showUploadList={false}
                style={{ display: 'block' }}
              >
                <div style={{
                  border: '1px dashed var(--border-color, #d9d9d9)',
                  borderRadius: 8,
                  padding: '24px 16px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: 'var(--bg-secondary, #fafafa)',
                  transition: 'border-color 0.2s',
                }}>
                  <FileTextOutlined
                    style={{ fontSize: 26, color: techpackFile ? 'var(--success-color)' : '#8c8c8c' }}
                  />
                  <p style={{ fontSize: 12, margin: '6px 0 2px' }}>
                    {techpackFile
                      ? <Text style={{ color: 'var(--success-color)' }}>✓ {techpackFile.name}</Text>
                      : 'Click or drag techpack PDF'
                    }
                  </p>
                  <p style={{ fontSize: 11, color: '#8c8c8c', margin: 0 }}>PDF only</p>
                </div>
              </Upload>
            </Col>
          </Row>

          <Button
            type="primary" block icon={<ThunderboltOutlined />}
            onClick={handleCalculate} loading={loading}
            disabled={!measurementFile}
            style={{ marginBottom: 16 }}
          >
            Calculate Consumption with AI
          </Button>

          <Alert
            type="info" showIcon
            title="How it works"
            description={
              <>
                AI reads your measurement chart, identifies garment panels, and applies standard
                formulas: <b>Knits</b> → L × W × GSM ÷ 10000 per panel in grams → kg total;{' '}
                <b>Woven</b> → panel area ÷ fabric width ÷ marker efficiency in meters.
                Seam allowances, cutting waste, and garment-wash shrinkage are added automatically.
              </>
            }
          />
        </Spin>
      )}

      {/* ── Step 2: Result ──────────────────────────────────────────── */}
      {step === 'result' && result && (
        <div>
          {rowAlert}
          {/* Classification / UOM / spec tags */}
          <Space wrap style={{ marginBottom: 12 }}>
            <Tag
              color={result.classification === 'Knits' ? 'purple' : 'blue'}
              style={{ fontSize: 13, padding: '2px 8px' }}
            >
              {result.classification}
            </Tag>
            <Tag color="geekblue" style={{ fontSize: 13, padding: '2px 8px' }}>
              {result.uom}
            </Tag>
            {result.gsm             && <Tag>GSM: {result.gsm}</Tag>}
            {result.fabricWidth     && <Tag>Width: {result.fabricWidth} cm</Tag>}
            {result.markerEfficiency && <Tag>Marker: {result.markerEfficiency}%</Tag>}
            {result.wastagePercent  && <Tag>Waste: {result.wastagePercent}%</Tag>}
          </Space>

          {/* AI assumptions */}
          {result.assumptions && (
            <Alert
              type="info" showIcon style={{ marginBottom: 16 }}
              title="AI Analysis"
              description={
                <Paragraph style={{ margin: 0, fontSize: 12 }}>
                  {result.assumptions}
                </Paragraph>
              }
            />
          )}

          {/* Parts breakdown (collapsible) */}
          {partsData.length > 0 && (
            <details style={{ marginBottom: 12 }}>
              <summary
                style={{ cursor: 'pointer', fontSize: 12, color: 'var(--primary-color)', userSelect: 'none' }}
              >
                Panel breakdown — {partsData.length} parts
                {result.sizes?.length > 6
                  ? ` · first 6 of ${result.sizes.length} sizes shown`
                  : ''}
              </summary>
              <Table
                size="small" pagination={false}
                dataSource={partsData} columns={partsColumns}
                style={{ marginTop: 8 }}
                scroll={{ x: 500 }}
              />
            </details>
          )}

          <Divider style={{ margin: '12px 0' }} />

          {/* Summary statistics */}
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={8}>
              <Statistic
                title="Smallest size"
                value={minVal}
                suffix={result.uom}
                styles={{ content: { fontSize: 15 } }}
              />
            </Col>
            <Col span={8}>
              <Statistic
                title="Average"
                value={avg}
                suffix={result.uom}
                styles={{ content: { fontSize: 15, color: 'var(--primary-color)' } }}
              />
            </Col>
            <Col span={8}>
              <Statistic
                title="Largest size"
                value={maxVal}
                suffix={result.uom}
                styles={{ content: { fontSize: 15 } }}
              />
            </Col>
          </Row>

          {/* Per-size consumption table */}
          <Text strong style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>
            Consumption per Size — {sizeData.length} sizes
          </Text>
          <Table
            size="small"
            pagination={false}
            bordered
            dataSource={sizeData}
            columns={sizeColumns}
            scroll={{ y: 280 }}
            tableLayout="fixed"
          />

          {/* Separate lining fabric consumption (CR C-9) */}
          {liningEntries.length > 0 && (
            <>
              <Divider style={{ margin: '12px 0' }} />
              <Alert
                type="warning" showIcon style={{ marginBottom: 12 }}
                title="Separate lining fabric detected"
                description="This garment has a distinct lining. The shell consumption above excludes lining. The button below writes the lining figure into the fabric row named at the top — to fill a lining row, add one and open this calculator from it."
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <Space wrap>
                  {liningEntries.map(([size, v]) => (
                    <Tag key={size} style={{ fontFamily: 'monospace', margin: 0 }}>{size}: {Number(v).toFixed(4)}</Tag>
                  ))}
                </Space>
                <Button icon={<CheckCircleOutlined />} onClick={handleApplyLiningAverage}>
                  Apply lining avg to this row ({liningAvg ?? '—'} {result.uom})
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
