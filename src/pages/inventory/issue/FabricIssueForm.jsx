import { useState, useCallback, useEffect, useMemo } from 'react';
import { App, Form, Input, Select, DatePicker, Card, Row, Col, Typography, Tag, Skeleton, Divider, Progress } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { hasPermission, getCurrentUser } from '../../../utils/permissions';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import {
  getIssueCuttingPos,
  getIssuableRolls,
  getIssue,
  createFabricIssue,
} from '../../../services/inventory/materialIssueService';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import { formatNumber } from '../../../utils/formatters';
import { sameUom } from '../../../utils/uomConversions';
import FabricIssueRollPicker from './FabricIssueRollPicker';
import FabricIssueSummaryPanel from './FabricIssueSummaryPanel';

const { Title, Text } = Typography;
const { TextArea } = Input;

// A Cutting PO line is one BOM fabric line. The API gives a line its fabric item's id, which two colours
// of one fabric share, so picking the second resolved to the first (U224); its place in the PO keys it.
const lineKey = (index) => String(index);
const lineIndexOf = (key) => Number(key);

const ReadOnlyField = ({ label, value }) => (
  <div>
    <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 4 }}>{label}</Text>
    <Text strong>{value || '—'}</Text>
  </div>
);

const FabricIssueForm = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { id } = useParams();
  const [form] = Form.useForm();
  const isEdit = Boolean(id);

  const [cuttingPOs, setCuttingPOs] = useState([]);
  const [selectedPO, setSelectedPO] = useState(null);
  const [selectedLine, setSelectedLine] = useState(null);
  const [availableRolls, setAvailableRolls] = useState([]);
  const [selectedRollIds, setSelectedRollIds] = useState([]);
  const [rollSplits, setRollSplits] = useState({});
  const [editRecord, setEditRecord] = useState(null);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(id));
  const [isDirty, setIsDirty] = useState(false);
  const { clearDirty } = useUnsavedChanges(isDirty);

  useEffect(() => {
    getIssueCuttingPos()
      .then((res) => setCuttingPOs(res.content || []))
      .catch(() => message.error('Failed to load approved Cutting POs'));
  }, [message]);

  // Edit-mode hydration: once cutting POs are loaded, fetch the issue record
  // and replay the user's original selections (PO → line → rolls → selection).
  useEffect(() => {
    if (!isEdit || !cuttingPOs.length) return;
    let cancelled = false;
    (async () => {
      try {
        const record = await getIssue(id);
        if (cancelled || !record) return;
        setEditRecord(record);
        setLoadingEdit(false);
        const po = cuttingPOs.find((p) => p.cuttingPONumber === record.cuttingPO);
        if (!po) return;
        const lineIndex = po.lines.findIndex((l) => l.orderNumber === record.cuttingPOLine);
        const line = lineIndex >= 0 ? po.lines[lineIndex] : null;
        setSelectedPO(po);
        setSelectedLine(line);
        form.setFieldsValue({
          cuttingPO: po.id,
          cuttingPOLine: line ? lineKey(lineIndex) : undefined,
          receivedBy: record.receivedBy,
          issueDate: record.issueDate ? dayjs(record.issueDate) : dayjs(),
          issuedBy: record.issuedBy,
          remarks: record.remarks,
        });
        if (line) {
          const rolls = await getIssuableRolls(line.orderNumber, line.fabricCode, po.branchId);
          if (cancelled) return;
          setAvailableRolls(rolls);
          const preselected = rolls
            .filter((r) => (record.rolls || []).some((ir) => ir.rollId === r.rollId))
            .map((r) => r.id);
          setSelectedRollIds(preselected);
        }
      } catch {
        message.error('Failed to load issue for edit');
        setLoadingEdit(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isEdit, id, cuttingPOs, form, message]);

  const poOptions = useMemo(
    () => cuttingPOs.map((po) => ({ label: `${po.cuttingPONumber} — ${po.style}`, value: po.id })),
    [cuttingPOs],
  );

  const lineOptions = useMemo(() => {
    if (!selectedPO) return [];
    return selectedPO.lines.map((line, index) => ({
      label: `${line.orderNumber} — ${line.fabric} (${line.bomRequired} ${line.uom})`,
      value: lineKey(index),
    }));
  }, [selectedPO]);

  const loadRollsForLine = useCallback(async (line) => {
    try {
      // Server-side filtered: In_Stock rolls of this fabric item with remaining
      // qty at the cutting PO's branch; order-earmarked rolls first, free stock after.
      const rolls = await getIssuableRolls(line.orderNumber, line.fabricCode, selectedPO?.branchId);
      setAvailableRolls(rolls);
    } catch {
      message.error('Failed to load available rolls');
    }
  }, [message, selectedPO?.branchId]);

  const resetRollState = useCallback(() => {
    setSelectedRollIds([]);
    setRollSplits({});
    setAvailableRolls([]);
  }, []);

  const handlePOChange = useCallback((poId) => {
    const po = cuttingPOs.find((p) => p.id === poId) || null;
    setSelectedPO(po);
    setSelectedLine(null);
    form.setFieldsValue({ cuttingPOLine: undefined });
    resetRollState();
    setIsDirty(true);
  }, [cuttingPOs, form, resetRollState]);

  const handleLineChange = useCallback((key) => {
    if (!selectedPO) return;
    const line = selectedPO.lines[lineIndexOf(key)] || null;
    setSelectedLine(line);
    resetRollState();
    if (line) loadRollsForLine(line);
    setIsDirty(true);
  }, [selectedPO, loadRollsForLine, resetRollState]);

  const handleSelectionChange = useCallback((keys) => {
    setSelectedRollIds(keys);
    setIsDirty(true);
  }, []);

  const handleSplit = useCallback((parentRollId, issueQty) => {
    const roll = availableRolls.find((r) => r.id === parentRollId);
    if (!roll) return;
    const remainingQty = Number((roll.weight - issueQty).toFixed(2));
    setRollSplits((prev) => ({
      ...prev,
      [parentRollId]: { issueQty, remainingQty },
    }));
    setSelectedRollIds((prev) => {
      const withoutParent = prev.filter((k) => k !== parentRollId);
      const issuedKey = `${parentRollId}::issued`;
      return withoutParent.includes(issuedKey) ? withoutParent : [...withoutParent, issuedKey];
    });
    setIsDirty(true);
  }, [availableRolls]);

  const handleCancelSplit = useCallback((parentRollId) => {
    setRollSplits((prev) => {
      const { [parentRollId]: _, ...rest } = prev;
      return rest;
    });
    setSelectedRollIds((prev) => prev.filter(
      (k) => k !== `${parentRollId}::issued` && k !== `${parentRollId}::remnant`,
    ));
    setIsDirty(true);
  }, []);

  const uomMismatch = useMemo(() => {
    if (!selectedLine || !availableRolls.length) return false;
    // by alias: the rolls say 'Kilogram' where the line may say 'KG'. A roll with no unit recorded
    // (GRNs saved before the API copied the PO line's) is not a mismatch: it shows the line's unit.
    return availableRolls.some((r) => r.uom && selectedLine.uom && !sameUom(r.uom, selectedLine.uom));
  }, [selectedLine, availableRolls]);

  const bomRequired = selectedLine?.bomRequired || 0;
  const uom = selectedLine?.uom || 'kg';

  const selectedRolls = useMemo(() => {
    const splitMap = new Map();
    Object.entries(rollSplits).forEach(([parentId, split]) => {
      splitMap.set(`${parentId}::issued`, { ...split, parentId });
    });
    const rolls = [];
    selectedRollIds.forEach((key) => {
      const split = splitMap.get(key);
      if (split) {
        // Object.entries stringifies keys — compare as strings so real
        // numeric stock ids still match (mock ids were already strings).
        const parent = availableRolls.find((r) => String(r.id) === String(split.parentId));
        // Issued slice is a NEW sub-roll with -A suffix — the remnant keeps
        // the original roll number and stays in stock (not selectable here).
        // stockId keeps the real inv_fabric_stock row id for the save payload.
        if (parent) rolls.push({ ...parent, id: key, stockId: parent.id, rollNumber: `${parent.rollNumber}-A`, weight: split.issueQty });
        return;
      }
      const direct = availableRolls.find((r) => r.id === key);
      if (direct) rolls.push({ ...direct, stockId: direct.id });
    });
    return rolls;
  }, [selectedRollIds, availableRolls, rollSplits]);

  const issueStats = useMemo(() => {
    const totalWeight = selectedRolls.reduce((sum, r) => sum + (Number(r.weight) || 0), 0);
    const issuedPct = bomRequired > 0 ? Math.min((totalWeight / bomRequired) * 100, 100) : 0;
    return { rollCount: selectedRolls.length, totalWeight, issuedPct };
  }, [selectedRolls, bomRequired]);

  const [saving, setSaving] = useState(false);

  const handleSubmit = useCallback(() => {
    // Issues are physical stock movements — once COMPLETED they cannot be
    // amended, only viewed (a cancel/reversal flow is a future enhancement).
    if (isEdit) {
      message.info('Completed issues cannot be amended — create a new issue instead');
      return;
    }
    form.validateFields().then(async (values) => {
      if (!selectedRollIds.length) {
        message.warning('Select at least one roll to issue');
        return;
      }
      if (uomMismatch) {
        message.error('UOM mismatch — resolve before submitting');
        return;
      }
      setSaving(true);
      try {
        const saved = await createFabricIssue({
          cuttingPoId: selectedPO.id,
          itemId: selectedLine?.id,
          itemCode: selectedLine?.fabricCode,
          receivedBy: values.receivedBy,
          issueDate: values.issueDate?.format('YYYY-MM-DD'),
          remarks: values.remarks,
          rolls: selectedRolls.map((r) => ({ fabricStockId: r.stockId, issuedQty: r.weight })),
        });
        message.success(`${saved.issueNumber} issued — stock cleared from inventory`);
        clearDirty();
        navigate('/inventory/issue');
      } catch (e) {
        message.error(e.errorMessage || e.message || 'Failed to save issue');
      } finally {
        setSaving(false);
      }
    }).catch(() => message.warning('Please fill all required fields'));
  }, [form, message, navigate, clearDirty, selectedRollIds, uomMismatch, selectedPO, selectedLine, selectedRolls, isEdit]);

  const currentUserName = getCurrentUser()?.name || '—';

  return (
    <div className="animate-fade-in-up">
      <PageHeader
        title={
          isEdit ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span>Edit Fabric Issue</span>
              {editRecord?.issueNumber && (
                <Tag
                  color="processing"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: 26,
                    padding: '0 10px',
                    fontSize: 13,
                    lineHeight: 1,
                    margin: 0,
                  }}
                >
                  {editRecord.issueNumber}
                </Tag>
              )}
            </span>
          ) : 'New Fabric Issue'
        }
        backPath="/inventory/issue"
        style={{ position: 'sticky', top: 64, zIndex: 10 }}
      >
        {hasPermission('inventory-issue', isEdit ? 'update' : 'add') && (
          <ActionButton action="save" text="Issue" loading={saving} onClick={handleSubmit} />
        )}
      </PageHeader>
      {isEdit && loadingEdit ? (
        <>
          <Card style={{ marginBottom: 24 }}>
            <Skeleton active paragraph={{ rows: 4 }} />
          </Card>
          <Card style={{ marginBottom: 24 }}>
            <Skeleton active paragraph={{ rows: 6 }} />
          </Card>
        </>
      ) : (
      <Form form={form} layout="vertical" onValuesChange={() => setIsDirty(true)}>
        <Row gutter={24} align="stretch" style={{ marginBottom: 24 }}>
          <Col xs={24} lg={16}>
            <Card style={{ height: '100%' }}>
              <Title level={5} style={{ marginBottom: 24 }}>Issue Details</Title>
              <Row gutter={24}>
                <Col xs={24} sm={24} md={12} lg={12}>
                  <Form.Item name="cuttingPO" label="Cutting PO" rules={[{ required: true, message: 'Select a Cutting PO' }]}>
                    <Select placeholder="Select Cutting PO" options={poOptions} onChange={handlePOChange} showSearch optionFilterProp="label" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={24} md={12} lg={12}>
                  <Form.Item name="cuttingPOLine" label="Cutting PO Line" rules={[{ required: true, message: 'Select a Cutting PO line' }]}>
                    <Select placeholder="Select PO line" options={lineOptions} onChange={handleLineChange} disabled={!selectedPO} showSearch optionFilterProp="label" />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={24}>
                <Col xs={24} sm={24} md={12} lg={12}>
                  <Form.Item label="Style">
                    <Input value={selectedLine?.style || selectedPO?.style || ''} readOnly placeholder="Auto-filled from Cutting PO" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={24} md={12} lg={12}>
                  <Form.Item name="receivedBy" label="Received By" rules={[{ required: true, message: 'Enter receiver name' }]}>
                    <Input placeholder="Name of receiver" />
                  </Form.Item>
                </Col>
              </Row>
              {isEdit && (
                <Row gutter={24}>
                  <Col xs={24}>
                    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                      <ReadOnlyField label="Issue Date" value={form.getFieldValue('issueDate')?.format?.('DD-MMM-YYYY')} />
                      <ReadOnlyField label="Issued By" value={form.getFieldValue('issuedBy') || currentUserName} />
                    </div>
                  </Col>
                </Row>
              )}
              {/* Hidden fields carry submit-time values without rendering inputs in add mode */}
              <Form.Item name="issueDate" initialValue={dayjs()} hidden><DatePicker /></Form.Item>
              <Form.Item name="issuedBy" initialValue={currentUserName} hidden><Input /></Form.Item>
              {selectedLine && (
                <>
                  <Divider style={{ margin: '20px 0 16px' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text type="secondary" style={{ fontSize: 13 }}>Issue Progress</Text>
                    <Text strong style={{ fontSize: 13 }}>{formatNumber(issueStats.issuedPct, 1)}%</Text>
                  </div>
                  <Progress
                    percent={Number(issueStats.issuedPct.toFixed(1))}
                    status={issueStats.issuedPct >= 100 ? 'success' : 'active'}
                    showInfo={false}
                  />
                </>
              )}
            </Card>
          </Col>
          <Col xs={24} lg={8}>
            <FabricIssueSummaryPanel
              cuttingPO={selectedPO}
              cuttingPOLine={selectedLine}
              selectedRolls={selectedRolls}
              bomRequired={bomRequired}
              uom={uom}
            />
          </Col>
        </Row>
        <Card style={{ marginBottom: 24 }}>
          <Title level={5} style={{ marginBottom: 16 }}>Roll Selection</Title>
          <FabricIssueRollPicker
            availableRolls={availableRolls}
            selectedRollIds={selectedRollIds}
            onSelectionChange={handleSelectionChange}
            rollSplits={rollSplits}
            onSplit={handleSplit}
            onCancelSplit={handleCancelSplit}
            bomRequired={bomRequired}
            uom={uom}
            uomMismatch={uomMismatch}
          />
        </Card>
        <Card>
          <Title level={5} style={{ marginBottom: 16 }}>Remarks</Title>
          <Form.Item name="remarks" noStyle><TextArea rows={3} placeholder="Issue remarks or special instructions" /></Form.Item>
        </Card>
      </Form>
      )}
    </div>
  );
};

export default FabricIssueForm;
