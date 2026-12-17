import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App, Card, Table, Space, Row, Col, Progress, Alert, InputNumber, Checkbox, Spin, Tag, Button, Tooltip } from 'antd';
import { InboxOutlined, ScissorOutlined, DeleteOutlined, RestOutlined, RollbackOutlined } from '@ant-design/icons';
import StatCard from '../../../components/StatCard';
import EmptyState from '../../../components/EmptyState';
import { FormSelect } from '../../../components/form';
import { formatNumber } from '../../../utils/formatters';
import { toastUnlessHandled } from '../../../utils/apiError';
import useCuttingMasters from '../../../hooks/useCuttingMasters';
import useModuleSelection from '../../../hooks/useModuleSelection';
import { getReconciliation, saveEndBit, returnToInventory, getCutPos } from '../../../services/production/cuttingService';
import { CUTTING, can } from '../shared/productionRights';

/**
 * A roll's end-bit weight, typed and then saved once, on blur or Enter. Saving on every keystroke sent a
 * PUT per digit, and the replies could land out of order and leave an earlier weight behind. The parent
 * re-keys it on the saved weight, so a reply resets what it shows.
 */
const EndBitInput = ({ value, onCommit }) => {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    const next = draft ?? 0;
    if (next !== value) onCommit(next);
  };
  return (
    <InputNumber size="small" min={0} step={0.05} value={draft} style={{ width: 100 }}
      onChange={setDraft} onBlur={commit} onPressEnter={commit} />
  );
};

/**
 * ENH-03 — fabric accountability: received vs used vs end-bits vs re-cut vs
 * waste, with a per-roll end-bit register (editable, with reuse flag — SME
 * practice: reusable end-bits go back for re-cutting / small parts).
 */
const ReconciliationTab = () => {
  const { message, modal } = App.useApp();
  const [cutPos, setCutPos] = useState([]);
  const { selectCutPo, defaultCutPoId } = useModuleSelection('cutting');
  const [cutPoId, setCutPoId] = useState(null);
  const [recon, setRecon] = useState(null);
  const { threshold } = useCuttingMasters();
  const reconcileTolerancePct = threshold('RECONCILE_TOLERANCE_PCT', 0.5);
  const [selectedRolls, setSelectedRolls] = useState([]);
  const [loading, setLoading] = useState(true);
  // End-bits are corrected with the update right, returns raised with add, as the server checks them
  const canAdd = can(CUTTING, 'add');
  const canUpdate = can(CUTTING, 'update');

  useEffect(() => {
    getCutPos().then((pos) => {
      const id = defaultCutPoId(pos);
      setCutPos(pos);
      setCutPoId(id);
      // With no approved Cut PO there is no reconciliation to wait for
      if (!id) setLoading(false);
    }).catch((e) => { toastUnlessHandled(message, e, 'Failed to load Cut POs'); setLoading(false); });
  }, [message, defaultCutPoId]);

  const pickCutPo = (v) => { selectCutPo(cutPos.find((p) => p.id === v)); setCutPoId(v); };

  // The Cut PO on screen now, so a reply that lands after the user moved to another one is dropped
  const shownPoRef = useRef(cutPoId);
  useEffect(() => { shownPoRef.current = cutPoId; }, [cutPoId]);

  const load = useCallback(async () => {
    if (!cutPoId) return;
    setLoading(true);
    setSelectedRolls([]);
    try {
      const next = await getReconciliation(cutPoId);
      if (shownPoRef.current === cutPoId) setRecon(next);
    } catch (e) { toastUnlessHandled(message, e, 'Failed to load reconciliation'); } finally { setLoading(false); }
  }, [cutPoId, message]);

  useEffect(() => { load(); }, [load]);

  /*
   * End-bit saves (weight and Reusable) go to the server one at a time, in the order they were made: two at
   * once could both insert the roll's first end-bit row, and a reply landing out of order could put an older
   * weight back on screen, which Return End-Bit then credits to stock. Only the newest reply is shown, and a
   * refused save re-reads the register so the field shows what is stored.
   */
  const saveQueue = useRef(Promise.resolve());
  const saveSeq = useRef(0);
  const handleEndBit = useCallback((rollNo, patch) => {
    const poId = cutPoId;
    saveSeq.current += 1;
    const seq = saveSeq.current;
    const run = async () => {
      let next = null;
      try {
        next = await saveEndBit(poId, rollNo, patch);
      } catch (e) {
        toastUnlessHandled(message, e, 'Could not save the end-bit');
        next = await getReconciliation(poId).catch(() => null);
      }
      if (next && seq === saveSeq.current && shownPoRef.current === poId) setRecon(next);
    };
    saveQueue.current = saveQueue.current.then(run);
    return saveQueue.current;
  }, [cutPoId, message]);

  // The unit the Cut PO's rolls are measured in: knits by weight, wovens by length
  const unit = recon?.uom || 'kg';

  const returnableQty = useCallback((row) => (row.status === 'IN_STOCK' ? row.received : row.endBit), []);
  const isReturnable = useCallback((row) => !row.returned && returnableQty(row) > 0, [returnableQty]);

  /** Return one or many rolls / end-bits to fabric inventory under a single FRT note. */
  const handleReturn = useCallback((rows) => {
    const list = Array.isArray(rows) ? rows : [rows];
    const totalKg = list.reduce((s, r) => s + returnableQty(r), 0);
    const breakdown = list.map((r) => `${r.rollNo} (${r.status === 'IN_STOCK' ? 'full roll' : 'end-bit'} · ${returnableQty(r).toFixed(3)} ${unit})`).join(', ');
    modal.confirm({
      title: `Return ${list.length} item${list.length > 1 ? 's' : ''} to fabric inventory?`,
      content: `${breakdown} — total ${totalKg.toFixed(3)} ${unit} will be stocked back under one Fabric Return Note.`,
      okText: 'Return to Inventory', cancelText: 'Cancel',
      onOk: async () => {
        // An end-bit weight still being saved is stored before the return reads it
        await saveQueue.current;
        const updated = await returnToInventory(cutPoId, list.map((r) => r.rollNo));
        setRecon(updated);
        setSelectedRolls([]);
        const ret = updated.rows.find((r) => r.rollNo === list[0].rollNo)?.returned;
        message.success(`${ret?.returnNo}: ${list.length} item${list.length > 1 ? 's' : ''} · ${totalKg.toFixed(3)} ${unit} returned to fabric inventory`);
      },
    });
  }, [cutPoId, modal, message, returnableQty, unit]);

  const columns = useMemo(() => [
    { title: 'Roll #', dataIndex: 'rollNo', width: 90, render: (v) => <code>{v}</code> },
    { title: `Received (${unit})`, dataIndex: 'received', width: 110, align: 'right', render: (v) => formatNumber(v, 3) },
    { title: `Used in Lays (${unit})`, dataIndex: 'used', width: 130, align: 'right', render: (v) => formatNumber(v, 3) },
    {
      title: `End-Bit (${unit})`, dataIndex: 'endBit', width: 130, align: 'center',
      render: (v, r) => {
        if (r.status !== 'USED') return '—';
        return canUpdate
          ? <EndBitInput key={`${r.rollNo}-${v}`} value={v} onCommit={(weight) => handleEndBit(r.rollNo, { weight })} />
          : formatNumber(v, 3);
      },
    },
    {
      title: 'Reusable?', dataIndex: 'reusable', width: 90, align: 'center',
      render: (v, r) => (r.status === 'USED'
        ? <Checkbox checked={v} disabled={!canUpdate} onChange={(e) => handleEndBit(r.rollNo, { reusable: e.target.checked })} />
        : null),
    },
    {
      title: `Variance (${unit})`, dataIndex: 'variance', width: 110, align: 'right',
      render: (v, r) => (r.status === 'USED'
        ? <span style={{ color: Math.abs(v) > r.received * (reconcileTolerancePct / 100) ? 'var(--error-color)' : 'var(--success-color)', fontWeight: 600 }}>{formatNumber(v, 3)}</span>
        : '—'),
    },
    {
      title: 'Status', dataIndex: 'status', width: 110, align: 'center',
      render: (v) => (v === 'USED' ? <Tag color="processing">Used</Tag> : <Tag>In Stock</Tag>),
    },
    {
      title: 'Return to Fabric Inventory', key: 'return', width: 210, align: 'center',
      render: (_, r) => {
        if (r.returned) {
          return (
            <Tooltip title={`Returned on ${r.returned.date} (${r.returned.type === 'ROLL' ? 'full roll' : 'end-bit'})`}>
              <Tag color="green"><code>{r.returned.returnNo}</code> · {formatNumber(r.returned.qty, 3)} {unit}</Tag>
            </Tooltip>
          );
        }
        if (!canAdd) return <span style={{ color: 'var(--text-secondary)' }}>—</span>;
        if (r.status === 'IN_STOCK') {
          return (
            <Button size="small" icon={<RollbackOutlined />} onClick={() => handleReturn(r)}>
              Return Roll ({formatNumber(r.received, 3)} {unit})
            </Button>
          );
        }
        if (r.endBit > 0) {
          return (
            <Tooltip title={r.reusable ? 'Reusable end-bit — stock back for re-cutting / small parts' : 'Tip: mark Reusable if this end-bit can be re-cut'}>
              <Button size="small" icon={<RollbackOutlined />} onClick={() => handleReturn(r)}>
                Return End-Bit ({formatNumber(r.endBit, 3)} {unit})
              </Button>
            </Tooltip>
          );
        }
        return <span style={{ color: 'var(--text-secondary)' }}>—</span>;
      },
    },
  ], [handleEndBit, handleReturn, reconcileTolerancePct, canAdd, canUpdate, unit]);

  if (!recon || loading) {
    return (
      <Card>
        <Space style={{ marginBottom: 16 }}>
          <FormSelect value={cutPoId} style={{ width: 280 }} placeholder="Cut PO"
            options={cutPos.map((p) => ({ value: p.id, label: `${p.cutPoNo} · ${p.styleNo}` }))} onChange={pickCutPo} />
        </Space>
        {loading ? <div style={{ textAlign: 'center', padding: 60 }}><Spin /></div> : (
          <EmptyState title="No reconciliation to show"
            description={cutPoId ? 'The reconciliation could not be loaded.' : 'The reconciliation shows here once a Cut PO is approved.'} />
        )}
      </Card>
    );
  }

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space size="large" wrap>
          <FormSelect value={cutPoId} style={{ width: 280 }}
            options={cutPos.map((p) => ({ value: p.id, label: `${p.cutPoNo} · ${p.styleNo}` }))} onChange={pickCutPo} />
          <div style={{ minWidth: 260 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
              Utilization {recon.utilizationPct}% {recon.utilizationPct < recon.utilizationWarnPct && '— below target'}
            </div>
            <Progress percent={Number(recon.utilizationPct)} status={recon.utilizationPct < recon.utilizationWarnPct ? 'exception' : 'normal'} />
          </div>
        </Space>
      </Card>

      {recon.utilizationPct < recon.utilizationWarnPct && (
        <Alert type="warning" showIcon style={{ marginBottom: 16 }}
          title={`Fabric utilization below ${recon.utilizationWarnPct}% — review end-bits and waste before closing this Cut PO`} />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={5}><StatCard title={`Received (${unit})`} value={formatNumber(recon.received, 3)} color="var(--primary-color)" icon={<InboxOutlined />} /></Col>
        <Col xs={12} md={5}><StatCard title={`Used in Lays (${unit})`} value={formatNumber(recon.used, 3)} color="var(--success-color)" icon={<ScissorOutlined />} /></Col>
        <Col xs={12} md={5}><StatCard title={`End-Bits (${unit})`} value={formatNumber(recon.endBitTotal, 3)} color="var(--warning-color)" icon={<RestOutlined />} /></Col>
        <Col xs={12} md={4}><StatCard title={`Re-Cut (${unit})`} value={formatNumber(recon.reCutKg, 3)} color="var(--warning-color)" icon={<ScissorOutlined />} /></Col>
        <Col xs={12} md={5}><StatCard title={`Waste (${unit})`} value={formatNumber(recon.waste, 3)} color="var(--error-color)" icon={<DeleteOutlined />} /></Col>
        <Col xs={12} md={5}><StatCard title={`Returned to Inventory (${unit})`} value={formatNumber(recon.returnedTotal, 3)} color="var(--success-color)" icon={<RollbackOutlined />} /></Col>
      </Row>

      <Card title="Per-Roll Reconciliation & End-Bit Register"
        extra={(
          <Space wrap>
            <span style={{ color: 'var(--text-secondary)' }}>In-stock rolls ({formatNumber(recon.inStock, 3)} {unit}) are excluded from waste</span>
            {canAdd && (
              <Button type="primary" size="small" icon={<RollbackOutlined />} disabled={!selectedRolls.length}
                onClick={() => handleReturn(recon.rows.filter((r) => selectedRolls.includes(r.rollNo)))}>
                Return Selected{selectedRolls.length ? ` (${selectedRolls.length} · ${formatNumber(recon.rows.filter((r) => selectedRolls.includes(r.rollNo)).reduce((s, r) => s + returnableQty(r), 0), 3)} ${unit})` : ''}
              </Button>
            )}
          </Space>
        )}>
        <Table rowKey="rollNo" size="small" columns={columns} dataSource={recon.rows} pagination={false} scroll={{ x: 1100 }}
          rowSelection={canAdd ? {
            selectedRowKeys: selectedRolls,
            onChange: setSelectedRolls,
            getCheckboxProps: (r) => ({ disabled: !isReturnable(r) }),
          } : undefined}
          footer={() => (
            <Space size="large" wrap>
              <span>Used + End-Bits + Re-Cut + Waste + In-Stock = <strong>{formatNumber(recon.used + recon.endBitTotal + recon.reCutKg + recon.waste + recon.inStock, 3)} {unit}</strong></span>
              <span>Received = <strong>{formatNumber(recon.received, 3)} {unit}</strong></span>
              <span style={{ color: 'var(--text-secondary)' }}>(must match within ±{reconcileTolerancePct}%)</span>
            </Space>
          )} />
      </Card>
    </div>
  );
};

export default ReconciliationTab;
