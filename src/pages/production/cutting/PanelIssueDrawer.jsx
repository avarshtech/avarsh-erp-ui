import { useEffect, useState } from 'react';
import { App, Drawer, Button, Space, Tag } from 'antd';
import dayjs from 'dayjs';
import { FormSelect } from '../../../components/form';
import useModuleSelection from '../../../hooks/useModuleSelection';
import { savePanelIssue } from '../../../services/production/cuttingService';
import PanelIssueFromPo from './PanelIssueFromPo';
import PanelIssueFreeText from './PanelIssueFreeText';
import { incompleteRowMessage, rowComplete } from '../shared/incompleteRows';
import { PRINT_BLOCKED, openSavePrintWindow, printSaved } from './printSaved';

const EMPTY_PO = { jobWorkPoId: null, processId: null, qty: {} };
const EMPTY_FREE = { processId: null, lines: [] };

/** What a free-text panel line needs before it can go out. */
const PANEL_FIELDS = [
  { key: 'panel', label: 'panel' },
  { key: 'size', label: 'size' },
  { key: 'issueQty', label: 'issue qty', filled: (v) => Number(v) > 0 },
];

/**
 * FR-08 — send cut panels out for printing / embroidery / washing with a DC. An in-house Cut PO issues against
 * an approved Cut Panel PO for its order, which fixes the process, job worker and dates (D4); an outsourced one
 * keeps the free-text issue.
 */
const PanelIssueDrawer = ({ open, cutPos, onClose, onSaved }) => {
  const { message } = App.useApp();
  const { selectCutPo, defaultCutPoId } = useModuleSelection('cutting');
  const [cutPoId, setCutPoId] = useState(null);
  const [fromPo, setFromPo] = useState(EMPTY_PO);
  const [free, setFree] = useState(EMPTY_FREE);
  const [saving, setSaving] = useState(false);
  // Every opening starts clean: a PO picked or quantities typed before a Cancel are not carried over
  useEffect(() => {
    if (!open) return;
    setCutPoId(defaultCutPoId(cutPos));
    setFromPo(EMPTY_PO);
    setFree(EMPTY_FREE);
  }, [open, cutPos, defaultCutPoId]);

  const po = cutPos.find((p) => p.id === cutPoId);
  const inHouse = po?.processingUnitType === 'UNIT';
  const total = inHouse
    ? Object.values(fromPo.qty).reduce((s, q) => s + (q || 0), 0)
    : free.lines.reduce((s, l) => s + (l.issueQty || 0), 0);

  const body = () => {
    if (inHouse) {
      const lines = Object.entries(fromPo.qty).filter(([, q]) => q > 0).map(([id, q]) => ({ jobWorkPoLineId: Number(id), issueQty: q }));
      if (!fromPo.jobWorkPoId) return 'Pick the approved Cut Panel PO these panels go out against';
      return lines.length ? { jobWorkPoId: fromPo.jobWorkPoId, processId: fromPo.processId, lines } : 'Enter the quantity to send on at least one line';
    }
    if (!free.processId) return 'Select the external process';
    // A half-filled line is refused and named rather than dropped; a line nothing was entered in is left out
    const incomplete = incompleteRowMessage(free.lines, PANEL_FIELDS);
    if (incomplete) return incomplete;
    const lines = free.lines.filter((l) => rowComplete(l, PANEL_FIELDS));
    return lines.length ? { processId: free.processId, lines } : 'Add at least one panel line with quantity';
  };

  const handleSave = async () => {
    if (!cutPoId) return message.warning('Select the Cut PO');
    const ready = body();
    if (typeof ready === 'string') return message.warning(ready);
    const printWindow = openSavePrintWindow('Preparing the delivery challan…');
    if (!printWindow) return message.warning(PRINT_BLOCKED);
    setSaving(true);
    try {
      const saved = await savePanelIssue({ cuttingPoId: cutPoId, issueDate: dayjs().format('YYYY-MM-DD'), ...ready });
      message.success(`${saved.panelPoNo} issued to ${saved.processName} — DC ready to print`);
      setFromPo(EMPTY_PO); setFree(EMPTY_FREE);
      onSaved();
      // The job-work delivery challan that goes with the panels
      if (!await printSaved(printWindow, (prints, org) => prints.panelChallanHtml({ issue: saved, cutPo: po, org }))) {
        message.warning(`${saved.panelPoNo} is saved, but its delivery challan did not print.`);
      }
    } catch {
      printWindow.close();
      // the API's own message has been shown
    } finally { setSaving(false); }
  };

  return (
    <Drawer
      title="Issue Cut Panels to External Process" size={inHouse ? 860 : 620} open={open} onClose={onClose} destroyOnHidden
      footer={(
        <Space style={{ float: 'right' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Total: <strong>{total}</strong> pcs</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={saving} onClick={handleSave}>Save &amp; Print DC</Button>
        </Space>
      )}
    >
      <Space size="middle" wrap style={{ marginBottom: 16 }}>
        <FormSelect value={cutPoId} style={{ width: 230 }} placeholder="Cut PO" aria-label="Cut PO"
          options={cutPos.map((p) => ({ value: p.id, label: `${p.cutPoNo} · ${p.styleNo}` }))}
          onChange={(v) => {
            selectCutPo(cutPos.find((p) => p.id === v));
            setCutPoId(v);
            setFromPo(EMPTY_PO); setFree(EMPTY_FREE);
          }} />
        {po && <Tag color={inHouse ? 'blue' : 'orange'}>{inHouse ? 'In-house — against a Cut Panel PO' : 'Outsourced unit'}</Tag>}
      </Space>
      {po && (inHouse
        ? <PanelIssueFromPo key={po.id} cutPo={po} value={fromPo} onChange={setFromPo} />
        : <PanelIssueFreeText key={po.id} po={po} value={free} onChange={setFree} />)}
    </Drawer>
  );
};

export default PanelIssueDrawer;
