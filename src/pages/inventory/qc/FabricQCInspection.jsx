import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { App, Form, Card, Row, Col, Select, DatePicker, Space, Input, Tag, Skeleton, Alert } from 'antd';
import { SaveOutlined, SendOutlined, BranchesOutlined, InfoCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import {
  getFabricQCById,
  getSubmittedGRNsForQC,
  getActiveDefectTypes,
  saveFabricQCDraft,
  submitFabricQC,
  getItemVariant,
  computePOLineItemReceipts,
  getFabricGRN,
} from '../../../services/inventory/inventoryService';
import { validateFabricQC } from '../../../utils/qcValidation';
import { QC_STATUS, ROLL_RESULT, getInventoryStatusLabel } from '../../../utils/inventoryConstants';
import { QC_STATUS_CONFIG } from '../../../utils/statusConfig';
import { formatCount, formatNumber } from '../../../utils/formatters';
import StatusTag from '../../../components/StatusTag';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import FabricQCParameters from './FabricQCParameters';
import FabricQCRollInspectionTable from './FabricQCRollInspectionTable';
import FabricQCDefectAnalysis from './FabricQCDefectAnalysis';
import FabricQCResultPanel from './FabricQCResultPanel';
import useInspectedLines, { lineOption } from './useInspectedLines';
import { toastUnlessHandled } from '../../../utils/apiError';

// The roll's specification (the PO variant's width and GSM) is `width` / `gsm` to the API and
// `stdWidth` / `stdGsm` on this screen; sending the screen's names saved nothing (U216).
const rollFromSaved = (r) => ({ ...r, stdWidth: r.stdWidth ?? r.width ?? null, stdGsm: r.stdGsm ?? r.gsm ?? null });
const rollToSave = (r) => ({ ...r, width: r.stdWidth ?? r.width ?? null, gsm: r.stdGsm ?? r.gsm ?? null });

/**
 * Fabric QC Inspection — card-grouped single-scroll layout.
 *
 * Section order (top → bottom):
 *   1. Inspection Header card (GRN, PO line item, date, inspector, remarks)
 *   2. Result panel (right column, stretches with header on desktop)
 *   3. QC Parameters card (9-parameter row-array A7)
 *   4. Pre-Roll Inspection card (with ±5% tolerance helper alert)
 *   5. Defect Analysis card (defect entry matrix)
 *
 * Slice-1 changes (no layout tabs per user feedback):
 *   - useUnsavedChanges hook (A3)
 *   - Inspector as editable text input (E9) — may be a third-party contractor
 *   - Tightened draft validation (E3) — GRN + PO line + date + inspector required on Draft
 *   - Normalised parameters row-array wiring (A7)
 *   - Mock data in new shape (A1 legacy fields dropped)
 *
 * Slice 2+ will add: Severity column (F1), Photos column (F2), Refer-back / Self-approval guards.
 */

const FabricQCInspection = () => {
  const { message } = App.useApp();
  const { id } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const isNew = !id || id === 'new';

  const [loading, setLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submittingForm, setSubmittingForm] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const { clearDirty } = useUnsavedChanges(isDirty);

  const [grns, setGrns] = useState([]);
  const [selectedGRN, setSelectedGRN] = useState(null);
  const [poLineItemId, setPoLineItemId] = useState(null);
  const [rolls, setRolls] = useState([]);
  const [defects, setDefects] = useState([]);
  const [defectTypes, setDefectTypes] = useState([]);
  const [qcData, setQcData] = useState(null);
  const [parameters, setParameters] = useState([]);
  const [poReceipts, setPoReceipts] = useState({});

  // True while the rolls on screen are the loaded QC's own: the GRN line they came from is set by
  // the load too, and rebuilding them from the GRN blanked every recorded result (U215). A GRN or
  // line the user picks clears it.
  const keepLoadedRolls = useRef(false);

  const readOnly =
    !isNew && qcData?.status && qcData.status !== QC_STATUS.DRAFT && qcData.status !== QC_STATUS.REFERRED_BACK;

  // ─── Load reference data ───────────────────────────────────────────────────
  useEffect(() => {
    getSubmittedGRNsForQC('Fabric').then(setGrns).catch((e) => toastUnlessHandled(message, e, 'Failed to load GRNs'));
    getActiveDefectTypes().then(setDefectTypes).catch((e) => toastUnlessHandled(message, e, 'Failed to load defect types'));
  }, [message]);

  // ─── Load existing QC record (edit / view) ────────────────────────────────
  useEffect(() => {
    if (isNew) return;
    setLoading(true);
    getFabricQCById(id)
      .then(async (data) => {
        if (!data) return;
        setQcData(data);
        // Fetch the full GRN so we have poId + lineItems even if the GRN is no
        // longer in QC_PENDING (the filtered `grns` list excludes those).
        const fullGrn = await getFabricGRN(data.grnId).catch(() => null);
        setSelectedGRN(fullGrn || { id: data.grnId, grnNumber: data.grnNumber });
        setPoLineItemId(data.poLineItemId);
        keepLoadedRolls.current = true;
        setRolls((data.rolls || []).map(rollFromSaved));
        setDefects(data.defects || []);
        setParameters(Array.isArray(data.parameters) ? data.parameters : []);
        form.setFieldsValue({
          grnId: data.grnId,
          poLineItemId: data.poLineItemId,
          inspectionDate: data.inspectionDate ? dayjs(data.inspectionDate) : null,
          inspector: data.inspector || '',
          remarks: data.remarks || '',
        });
      })
      .catch((e) => toastUnlessHandled(message, e, 'Failed to load QC inspection'))
      .finally(() => setLoading(false));
  }, [id, isNew, form, message]);

  // ─── Fetch cumulative receipts across all GRNs for this PO ───────────────
  // Needed to show the supplier over-supply allowance vs the original PO quantity.
  useEffect(() => {
    if (!selectedGRN?.poId) { setPoReceipts({}); return; }
    let cancelled = false;
    computePOLineItemReceipts(selectedGRN.poId)
      .then((receipts) => { if (!cancelled) setPoReceipts(receipts || {}); })
      .catch(() => { if (!cancelled) setPoReceipts({}); });
    return () => { cancelled = true; };
  }, [selectedGRN?.poId]);

  // ─── Materialise rolls when line item changes ─────────────────────────────
  useEffect(() => {
    if (keepLoadedRolls.current) return;
    if (!selectedGRN || !poLineItemId) { setRolls([]); return; }
    const grn = grns.find((g) => g.id === selectedGRN.id) || selectedGRN;
    const lineItems = grn?.lineItems || [];
    const lineItem = lineItems.find((li) => li.poLineItemId === poLineItemId || li.id === poLineItemId);
    if (!lineItem) return;
    Promise.resolve(lineItem.variantId ? getItemVariant(lineItem.variantId) : null).then((v) => {
      const stdWidth = v?.attributes?.width ?? lineItem.width ?? null;
      const stdGsm = v?.attributes?.gsm ?? lineItem.gsm ?? null;
      const newRolls = (lineItem.rolls || []).map((r) => ({
        rollNumber: r.rollNumber,
        itemCode: lineItem.itemCode,
        // Snapshot the variant identity (from the GRN line) so QC/return/debit records keep it.
        variantCode: lineItem.variantCode || v?.variantCode || '',
        variantName: lineItem.variantName || v?.variantName || '',
        description: lineItem.description,
        qty: r.receivingQty || r.qty || 0,
        uom: lineItem.uom || v?.primaryUom || '',
        stdWidth,
        stdGsm,
        actualWidth: null,
        actualGsm: null,
        result: null,   // inspector selects PASS / FAIL per roll
      }));
      setRolls(newRolls);
    });
  }, [selectedGRN, poLineItemId, grns]);

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const handleGRNChange = useCallback((grnId) => {
    const grn = grns.find((g) => g.id === grnId);
    keepLoadedRolls.current = false;
    setSelectedGRN(grn || null);
    setPoLineItemId(null);
    setRolls([]);
    setDefects([]);
    form.setFieldsValue({ poLineItemId: undefined });
    setIsDirty(true);
  }, [grns, form]);

  const handleParameterChange = useCallback((key, nextRow) => {
    setParameters((prev) => {
      const existingIdx = prev.findIndex((p) => p.key === key);
      if (existingIdx === -1) return [...prev, nextRow];
      const next = [...prev];
      next[existingIdx] = { ...next[existingIdx], ...nextRow };
      return next;
    });
    setIsDirty(true);
  }, []);

  const handleLineChange = useCallback((lineId) => {
    keepLoadedRolls.current = false;
    setPoLineItemId(lineId);
  }, []);

  const handleRollChange = useCallback((idx, field, value) => {
    setRolls((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
    setIsDirty(true);
  }, []);

  const handleDefectChange = useCallback((idx, field, value) => {
    setDefects((prev) => prev.map((d, i) => (i === idx ? { ...d, [field]: value } : d)));
    setIsDirty(true);
  }, []);

  const handleAddDefect = useCallback(() => {
    setDefects((prev) => [...prev, { rollNumber: null, defectTypeId: null, defectTypeName: '', count: 1, remarks: '' }]);
    setIsDirty(true);
  }, []);

  const handleRemoveDefect = useCallback((idx) => {
    setDefects((prev) => prev.filter((_, i) => i !== idx));
    setIsDirty(true);
  }, []);

  // ─── Derived data ──────────────────────────────────────────────────────────
  const inspectedLines = useInspectedLines('Fabric', selectedGRN?.id, isNew);
  const lineItemOptions = useMemo(
    () => (selectedGRN?.lineItems || []).map((li) => lineOption(li, inspectedLines)),
    [selectedGRN, inspectedLines],
  );

  const defectTypeOptions = useMemo(
    () => defectTypes.filter((d) => d.active).map((d) => ({ label: d.name, value: d.id })),
    [defectTypes],
  );

  const rollOptions = useMemo(
    () => rolls.map((r) => ({ label: r.rollNumber, value: r.rollNumber })),
    [rolls],
  );

  const selectedLineItem = useMemo(() => {
    const lineItems = selectedGRN?.lineItems || [];
    return lineItems.find((li) => li.poLineItemId === poLineItemId || li.id === poLineItemId) || null;
  }, [selectedGRN, poLineItemId]);

  // Supply notice vs the originally requested PO line quantity, across all GRNs.
  // Inspectors need to see whether the supplier over-shipped (allowance) or
  // under-shipped (shortage) so they can plan inspection + downstream stock actions.
  const supplyNotice = useMemo(() => {
    const qtyOrdered = Number(selectedLineItem?.poQty || selectedLineItem?.orderedQty || 0);
    const qtyReceived = poLineItemId != null ? Number(poReceipts[poLineItemId] || 0) : 0;
    if (qtyOrdered <= 0 || qtyReceived <= 0) return null;
    const uom = selectedLineItem?.uom || selectedLineItem?.rolls?.[0]?.uom || '';
    const rawAllowance = selectedLineItem?.defaultAllowance ?? selectedLineItem?.rolls?.[0]?.defaultAllowance;
    const allowance = Number.isFinite(Number(rawAllowance)) ? Number(rawAllowance) : null;
    if (qtyReceived > qtyOrdered) {
      return { kind: 'extra', qtyOrdered, qtyReceived, diff: qtyReceived - qtyOrdered, pct: ((qtyReceived - qtyOrdered) / qtyOrdered) * 100, uom, allowance };
    }
    if (qtyReceived < qtyOrdered) {
      return { kind: 'short', qtyOrdered, qtyReceived, diff: qtyOrdered - qtyReceived, pct: ((qtyOrdered - qtyReceived) / qtyOrdered) * 100, uom, allowance };
    }
    return null;
  }, [selectedLineItem, poReceipts, poLineItemId]);

  // Counts follow the inspector's per-roll selection — nothing is inferred from
  // the width/GSM tolerance or the defect count any more.
  const passCount = useMemo(
    () => rolls.filter((r) => r.result === ROLL_RESULT.PASS).length,
    [rolls],
  );
  const failCount = useMemo(
    () => rolls.filter((r) => r.result === ROLL_RESULT.FAIL).length,
    [rolls],
  );

  const overallResult =
    rolls.length === 0 || passCount + failCount < rolls.length
      ? 'Pending'   // at least one roll still undecided
      : failCount > 0
      ? 'Fail'
      : 'Pass';

  // ─── Payload + save/submit ────────────────────────────────────────────────
  const buildPayload = () => {
    const values = form.getFieldsValue();
    return {
      id: qcData?.id,
      qcNumber: qcData?.qcNumber,
      version: qcData?.version,
      grnId: selectedGRN?.id,
      grnNumber: selectedGRN?.grnNumber,
      poLineItemId,
      // The QC list shows and searches this; the API keeps it as sent, so it was blank (U232). Its column holds 255.
      fabricDescription: (selectedLineItem?.variantName || selectedLineItem?.description || qcData?.fabricDescription || '')
        .slice(0, 255) || null,
      inspectionDate: values.inspectionDate ? dayjs(values.inspectionDate).format('YYYY-MM-DD') : null,
      inspector: values.inspector || '',
      remarks: values.remarks || '',
      parameters,
      rolls: rolls.map(rollToSave),
      defects,
      overallResult,
      rollCount: rolls.length,
      rollsPassed: passCount,
      rollsFailed: failCount,
    };
  };

  const handleSaveDraft = async () => {
    if (savingDraft || submittingForm) return;
    if (!isNew && !isDirty) {
      message.warning('No changes detected.');
      return;
    }
    const payload = buildPayload();
    const errors = validateFabricQC(payload, false, { grn: selectedGRN });
    if (errors.length) {
      errors.slice(0, 3).forEach((e) => message.error(e));
      return;
    }
    setSavingDraft(true);
    try {
      await saveFabricQCDraft(payload);
      message.success('Draft saved');
      clearDirty();
      navigate('/inventory/qc');
    } catch (err) {
      toastUnlessHandled(message, err, 'Failed to save draft');
      setSavingDraft(false);
    }
  };

  const handleSubmit = async () => {
    if (savingDraft || submittingForm) return;
    const payload = buildPayload();
    const errors = validateFabricQC(payload, true, { grn: selectedGRN });
    if (errors.length) {
      errors.slice(0, 5).forEach((e) => message.error(e));
      return;
    }
    setSubmittingForm(true);
    try {
      await submitFabricQC(payload);
      message.success('QC submitted for approval');
      clearDirty();
      navigate('/inventory/qc');
    } catch (err) {
      toastUnlessHandled(message, err, 'Failed to submit QC');
      setSubmittingForm(false);
    }
  };

  return (
    <div className="animate-fade-in-up inv-page">
      <PageHeader
        title={
          isNew ? (
            'New Fabric QC Inspection'
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, lineHeight: 1, flexWrap: 'wrap' }}>
              <span>Fabric QC Inspection</span>
              {qcData?.qcNumber && (
                <Tag
                  color="blue"
                  style={{
                    fontSize: 13,
                    lineHeight: 1.4,
                    padding: '4px 12px',
                    borderRadius: 999,
                    fontFamily: 'monospace',
                    fontWeight: 600,
                    margin: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  {qcData.qcNumber}
                </Tag>
              )}
              {qcData?.status && (
                <StatusTag
                  status={qcData.status}
                  config={QC_STATUS_CONFIG}
                  getLabel={getInventoryStatusLabel}
                />
              )}
            </span>
          )
        }
        backPath="/inventory/qc"
        style={{ position: 'sticky', top: 64, zIndex: 10 }}
      >
        <Space wrap>
          {!readOnly && (
            <ActionButton
              action="save"
              variant="draft"
              text="Save Draft"
              icon={<SaveOutlined />}
              onClick={handleSaveDraft}
              loading={savingDraft}
            />
          )}
          {!readOnly && (
            <ActionButton
              action="save"
              text="Submit"
              icon={<SendOutlined />}
              onClick={handleSubmit}
              loading={submittingForm}
            />
          )}
        </Space>
      </PageHeader>

      {loading ? (
        <Card size="small"><Skeleton active paragraph={{ rows: 8 }} /></Card>
      ) : (
        <>
          <Row gutter={24} align="stretch" style={{ marginBottom: 24 }}>
            <Col xs={24} lg={16}>
              <Card
                title="Inspection Header"
                size="small"
                style={{ height: '100%', borderLeft: '3px solid var(--primary-color)' }}
              >
                <Form form={form} layout="vertical" onValuesChange={() => setIsDirty(true)}>
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        label="GRN Number"
                        name="grnId"
                        rules={[{ required: true, message: 'Select GRN' }]}
                      >
                        <Select
                          placeholder="Select submitted GRN"
                          showSearch
                          optionFilterProp="label"
                          disabled={readOnly}
                          options={grns.map((g) => ({ label: g.grnNumber, value: g.id }))}
                          onChange={handleGRNChange}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        label="PO Line Item"
                        name="poLineItemId"
                        rules={[{ required: true, message: 'Pick a PO line item' }]}
                      >
                        <Select
                          placeholder={selectedGRN ? 'Select line item' : 'Pick a GRN first'}
                          disabled={!selectedGRN || readOnly}
                          options={lineItemOptions}
                          onChange={handleLineChange}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        label="Inspection Date"
                        name="inspectionDate"
                        rules={[{ required: true, message: 'Select date' }]}
                        initialValue={dayjs()}
                      >
                        <DatePicker
                          style={{ width: '100%' }}
                          disabled={readOnly}
                          disabledDate={(d) => {
                            if (!d) return false;
                            if (d.isAfter(dayjs(), 'day')) return true;
                            if (selectedGRN?.grnDate && d.isBefore(dayjs(selectedGRN.grnDate).startOf('day'))) return true;
                            return false;
                          }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        label="Inspector Name"
                        name="inspector"
                        rules={[{ required: true, message: 'Enter inspector name' }]}
                        tooltip="Name of the physical inspector performing the QC. May be an external contractor — not necessarily the ERP user filling this form."
                      >
                        <Input placeholder="e.g. Karthik Raman" disabled={readOnly} maxLength={100} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={16}>
                    <Col xs={24}>
                      <Form.Item label="Remarks" name="remarks">
                        <Input.TextArea
                          rows={2}
                          placeholder="Optional inspection notes"
                          disabled={readOnly}
                          maxLength={500}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </Form>
                {supplyNotice && (
                  <Alert
                    type={supplyNotice.kind === 'extra' ? 'info' : 'warning'}
                    showIcon
                    icon={supplyNotice.kind === 'extra' ? <InfoCircleOutlined /> : <WarningOutlined />}
                    style={{ marginTop: 4 }}
                    title={
                      supplyNotice.kind === 'extra' ? (
                        <span>
                          Supplier sent <strong>{formatNumber(supplyNotice.pct, 2)}%</strong> extra over the requested PO quantity — {formatCount(supplyNotice.diff)} {supplyNotice.uom} above the ordered {formatCount(supplyNotice.qtyOrdered)} {supplyNotice.uom}.
                          {supplyNotice.allowance != null && <> Item allowance: <strong>{formatNumber(supplyNotice.allowance, 2)}%</strong>.</>}
                        </span>
                      ) : (
                        <span>
                          Supplier short by <strong>{formatNumber(supplyNotice.pct, 2)}%</strong> from the requested PO quantity — received {formatCount(supplyNotice.qtyReceived)} {supplyNotice.uom} of ordered {formatCount(supplyNotice.qtyOrdered)} {supplyNotice.uom} ({formatCount(supplyNotice.diff)} {supplyNotice.uom} short).
                          {supplyNotice.allowance != null && <> Item allowance: <strong>{formatNumber(supplyNotice.allowance, 2)}%</strong>.</>}
                        </span>
                      )
                    }
                  />
                )}
              </Card>
            </Col>

            <Col xs={24} lg={8}>
              <FabricQCResultPanel
                rollsTotal={rolls.length}
                rollsPassed={passCount}
                rollsFailed={failCount}
                overallResult={overallResult}
                preparedBy={form.getFieldValue('inspector') || qcData?.inspector}
                preparedAt={qcData?.inspectionDate}
                approver={qcData?.approver}
                approvalStatus={qcData?.approvalStatus}
              />
            </Col>
          </Row>

          <div style={{ marginBottom: 24 }}>
            <FabricQCParameters
              parameters={parameters}
              onParameterChange={handleParameterChange}
              readOnly={readOnly}
            />
          </div>

          <Card
            title={<Space><BranchesOutlined /><span>Pre-Roll Inspection</span></Space>}
            size="small"
            style={{ marginBottom: 24 }}
          >
            <FabricQCRollInspectionTable
              rolls={rolls}
              onRollChange={handleRollChange}
              readOnly={readOnly}
            />
          </Card>

          <FabricQCDefectAnalysis
            defects={defects}
            rollOptions={rollOptions}
            defectTypeOptions={defectTypeOptions}
            onDefectChange={handleDefectChange}
            onAddDefect={handleAddDefect}
            onRemoveDefect={handleRemoveDefect}
            readOnly={readOnly}
          />
        </>
      )}
    </div>
  );
};

export default FabricQCInspection;
