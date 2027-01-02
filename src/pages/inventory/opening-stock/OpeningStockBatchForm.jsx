import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  App, Form, Input, DatePicker, Card, Row, Col, Button, Space, Popconfirm, Tag, Alert,
} from 'antd';
import { SaveOutlined, CheckCircleOutlined, CloseCircleOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import PageHeader from '../../../components/PageHeader';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import {
  getBatch, createDraftBatch, updateDraftBatch, postBatch, cancelBatch,
} from '../../../services/inventory/openingStockService';
import {
  OPENING_STOCK_BATCH_STATUS,
  OPENING_STOCK_STATUS_COLOR,
  OPENING_STOCK_STATUS_LABEL,
} from '../../../utils/openingStockConstants';
import { hasPermission } from '../../../utils/permissions';
import CsvUploadCard from './CsvUploadCard';
import OpeningStockFabricRollTable from './OpeningStockFabricRollTable';
import OpeningStockAccessoriesItemTable from './OpeningStockAccessoriesItemTable';
import { BatchFormSkeleton } from './OpeningStockSkeletons';
import BranchField from '../../../components/branch/BranchField';
import { useBranch } from '../../../context/BranchContext';
import { toastUnlessHandled } from '../../../utils/apiError';
import postedBatchSummary from './postedBatchSummary';
import { DATE_INPUT_FORMATS } from '../../../utils/uiConstants';

const { TextArea } = Input;

// Each row gets a client key of its own, so deleting a row does not hand the next row its picker (U236)
let lastRowKey = 0;
const keyRows = (lines) => (lines || []).map((line) => ({ ...line, _key: ++lastRowKey }));
const linesOf = (b, batchType) => keyRows(batchType === 'FABRIC' ? b.fabricLines : b.accessoriesLines);

/**
 * Shared batch form — handles both FABRIC and ACCESSORIES via the batchType
 * route segment. Read-only when the loaded batch is POSTED or CANCELLED.
 *
 * State contract:
 *   batch: { id, batchNumber, status, referenceDate, notes, ... } | null
 *   rows:  array of line DTOs (fabric or accessories depending on type)
 */
const OpeningStockBatchForm = ({ batchType }) => {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const { id } = useParams();
  const [form] = Form.useForm();
  const { isMultiBranch } = useBranch();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [posting, setPosting] = useState(false);
  const [batch, setBatch] = useState(null);
  const [rows, setRows] = useState([]);
  // A long manual or CSV entry is not lost to a stray click: leaving asks first (U237)
  const [isDirty, setIsDirty] = useState(false);
  const { clearDirty } = useUnsavedChanges(isDirty);
  const markSaved = () => { setIsDirty(false); clearDirty(); };

  const isEdit = Boolean(id);
  const status = batch?.status;
  const terminal = status === OPENING_STOCK_BATCH_STATUS.POSTED
                || status === OPENING_STOCK_BATCH_STATUS.CANCELLED;

  // Per-operation gates. Admins get everything via isAdminRole() bypass;
  // staff need each op granted explicitly in role config.
  const canAdd    = hasPermission('opening-stock', 'add');
  const canUpdate = hasPermission('opening-stock', 'update');
  const canPost   = hasPermission('opening-stock', 'post');

  // User can still edit the form only if batch isn't terminal AND they have
  // either add (new batch) or update (existing draft) permission.
  const writable = !terminal && (isEdit ? canUpdate : canAdd);
  const readOnly = !writable;

  // ─── Load existing batch ────────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const b = await getBatch(id);
        setBatch(b);
        form.setFieldsValue({
          referenceDate: b.referenceDate ? dayjs(b.referenceDate) : null,
          branchId: b.branchId,
          notes: b.notes,
        });
        setRows(linesOf(b, batchType));
      } catch (err) {
        toastUnlessHandled(message, err, 'Failed to load batch');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, batchType, form, message]);

  // ─── Row mutators ───────────────────────────────────────────────────────
  const patchRow = useCallback((idx, changes) => {
    setRows((prev) => prev.map((r, i) => i === idx ? { ...r, ...changes } : r));
    setIsDirty(true);
  }, []);

  const addRow = useCallback(() => {
    const blank = batchType === 'FABRIC'
      ? { rollNumber: '', quantity: null, unitCost: 0 }
      : { size: '', color: '', quantity: null, unitCost: 0 };
    setRows((prev) => [...prev, ...keyRows([blank])]);
    setIsDirty(true);
  }, [batchType]);

  const removeRow = useCallback((idx) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
    setIsDirty(true);
  }, []);

  const handleCsvLoad = useCallback((lines) => {
    setRows((prev) => [...prev, ...keyRows(lines)]);
    if (lines?.length) setIsDirty(true);
  }, []);

  // ─── Validation ─────────────────────────────────────────────────────────
  const validateRows = useCallback(() => {
    if (rows.length === 0) {
      throw new Error('At least one row is required before saving.');
    }
    rows.forEach((r, i) => {
      if (!r.itemId || !r.itemCode) {
        throw new Error(`Row ${i + 1}: item is required`);
      }
      if (!(Number(r.quantity) > 0)) {
        throw new Error(`Row ${i + 1}: quantity must be > 0`);
      }
      if (batchType === 'FABRIC' && !r.rollNumber) {
        throw new Error(`Row ${i + 1}: roll number is required`);
      }
    });
  }, [rows, batchType]);

  // The header's required fields (reference date) are checked before the rows
  const validateHeader = async () => {
    try {
      await form.validateFields();
      return true;
    } catch (e) {
      message.warning(e?.errorFields?.[0]?.errors?.[0] || 'Fill in the required fields before saving.');
      return false;
    }
  };

  // ─── Save draft / Post / Cancel ────────────────────────────────────────
  const buildPayload = () => {
    const values = form.getFieldsValue();
    const lines = rows.map(({ _key, ...line }) => line);
    return {
      batchType,
      referenceDate: values.referenceDate ? values.referenceDate.format('YYYY-MM-DD') : null,
      notes: values.notes,
      // The store these balances belong to; every posted lot inherits it
      branchId: values.branchId ?? batch?.branchId ?? null,
      // The version this draft was read at, for the API to refuse a save over someone else's edit
      // once it echoes and checks one (U245); until then it is absent and nothing is sent
      version: batch?.version,
      fabricLines: batchType === 'FABRIC' ? lines : [],
      accessoriesLines: batchType === 'ACCESSORIES' ? lines : [],
    };
  };

  const handleSaveDraft = async () => {
    if (!(await validateHeader())) return;
    try { validateRows(); } catch (e) { return message.warning(e.message); }
    setSaving(true);
    try {
      const payload = buildPayload();
      const saved = batch?.id
        ? await updateDraftBatch(batch.id, payload)
        : await createDraftBatch(payload);
      setBatch(saved);
      setRows(linesOf(saved, batchType));
      markSaved();
      message.success(`Batch ${saved.batchNumber} saved as draft`);
      if (!batch?.id) {
        navigate(`/inventory/opening-stock/${batchType.toLowerCase()}/${saved.id}`, { replace: true });
      }
    } catch (err) {
      toastUnlessHandled(message, err, 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handlePost = async () => {
    if (!(await validateHeader())) return;
    try { validateRows(); } catch (e) { return message.warning(e.message); }
    modal.confirm({
      title: 'Post Opening Stock Batch?',
      content: (
        <div>
          <p>This will write <strong>{rows.length} row(s)</strong> into the stock register with
             source <strong>OPENING_BALANCE</strong>. Posted batches cannot be reversed through this screen.</p>
          <p>Any corrections must go through Stock Adjustment later.</p>
        </div>
      ),
      okText: 'Post',
      okButtonProps: { type: 'primary' },
      onOk: async () => {
        // Save first to persist any edits, then post.
        setPosting(true);
        try {
          const payload = buildPayload();
          const saved = batch?.id
            ? await updateDraftBatch(batch.id, payload)
            : await createDraftBatch(payload);
          // Kept before posting: when the post fails, a retry updates this draft instead of creating a
          // second batch with the same rows, which a later post would add to stock twice (U235)
          setBatch(saved);
          setRows(linesOf(saved, batchType));
          markSaved();
          const posted = await postBatch(saved.id);
          setBatch(posted);
          setRows(linesOf(posted, batchType));
          message.success(`Batch ${posted.batchNumber} posted — ${posted.totalRows} row(s) added to stock`);
        } catch (err) {
          toastUnlessHandled(message, err, 'Failed to post batch');
        } finally {
          setPosting(false);
        }
      },
    });
  };

  const handleCancel = async () => {
    if (!batch?.id) return;
    try {
      const cancelled = await cancelBatch(batch.id);
      setBatch(cancelled);
      markSaved();
      message.success(`Batch ${cancelled.batchNumber} cancelled`);
    } catch (err) {
      toastUnlessHandled(message, err, 'Failed to cancel batch');
    }
  };

  // ─── Render ─────────────────────────────────────────────────────────────
  const title = useMemo(() => {
    const typeName = batchType === 'FABRIC' ? 'Fabric' : 'Accessories';
    if (batch?.batchNumber) return `${typeName} Opening Stock — ${batch.batchNumber}`;
    return `New ${typeName} Opening Stock Batch`;
  }, [batch, batchType]);

  // Edit/view mode initial load — show the structural skeleton rather than a
  // bare spinner. Lets the user perceive the form shape while the batch loads.
  if (loading) {
    return <BatchFormSkeleton />;
  }

  return (
    <div className="animate-fade-in-up">
      <PageHeader
        title={title}
        onBack={() => navigate('/inventory/opening-stock')}
        extra={status && (
          <Tag color={OPENING_STOCK_STATUS_COLOR[status]}>
            {OPENING_STOCK_STATUS_LABEL[status]}
          </Tag>
        )}
      />

      {readOnly && (
        <Alert
          type={status === OPENING_STOCK_BATCH_STATUS.POSTED ? 'success' : 'warning'}
          showIcon
          style={{ marginBottom: 16 }}
          title={status === OPENING_STOCK_BATCH_STATUS.POSTED
            ? postedBatchSummary(batch)
            : 'This batch was cancelled.'}
        />
      )}

      <Card title="Batch Details" size="small" style={{ marginBottom: 16 }}>
        <Form form={form} layout="vertical" disabled={readOnly} onValuesChange={() => setIsDirty(true)}>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              {isMultiBranch ? (
                <BranchField label="Branch (store)" disabled={readOnly} />
              ) : <BranchField />}
              <Form.Item
                name="referenceDate"
                label="As-of Date"
                rules={[{ required: true, message: 'Reference date is required' }]}
                initialValue={dayjs()}
              >
                <DatePicker style={{ width: '100%' }} format={DATE_INPUT_FORMATS} />
              </Form.Item>
            </Col>
            <Col xs={24} md={16}>
              <Form.Item name="notes" label="Notes">
                <TextArea rows={2} placeholder="Optional — source system, stockroom section, etc." />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Card>

      {!readOnly && <CsvUploadCard batchType={batchType} onLoad={handleCsvLoad} disabled={readOnly} />}

      <Card title={`${batchType === 'FABRIC' ? 'Rolls' : 'Variants'}`} size="small" style={{ marginBottom: 16 }}>
        {batchType === 'FABRIC' ? (
          <OpeningStockFabricRollTable
            rows={rows} onChange={patchRow} onAdd={addRow} onRemove={removeRow}
            readOnly={readOnly}
          />
        ) : (
          <OpeningStockAccessoriesItemTable
            rows={rows} onChange={patchRow} onAdd={addRow} onRemove={removeRow}
            readOnly={readOnly}
          />
        )}
      </Card>

      {!readOnly && (
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/inventory/opening-stock')}>
            Back
          </Button>
          <Button icon={<SaveOutlined />} onClick={handleSaveDraft} loading={saving}>
            Save Draft
          </Button>
          {canPost && (
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={handlePost}
              loading={posting}
            >
              Post Batch
            </Button>
          )}
          {batch?.id && canUpdate && (
            <Popconfirm
              title="Cancel this draft?"
              description="This marks the batch as cancelled. Rows will not be written to stock."
              okText="Yes, Cancel"
              onConfirm={handleCancel}
            >
              <Button danger icon={<CloseCircleOutlined />}>Cancel Batch</Button>
            </Popconfirm>
          )}
        </Space>
      )}
    </div>
  );
};

export default OpeningStockBatchForm;
