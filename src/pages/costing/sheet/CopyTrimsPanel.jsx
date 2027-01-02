import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, AutoComplete, Button, Modal, Radio, Space, Typography } from 'antd';
import { CopyOutlined } from '@ant-design/icons';
import { getCostSheetByCostingId, searchCostSheets } from '../../../services/costing/costingService';
import { EDITABLE_STATUSES } from '../../../utils/costingConstants';
import { toastUnlessHandled } from '../../../utils/apiError';
import { useSheet } from './CostingSheetContext';
import {
  DUPLICATE_RULES, TRIM_SECTIONS, buildApplyRows, countDuplicates, countRows, pickTrims, sourceProblem, toNewRows,
} from './model/copyTrims';

const { Text } = Typography;

const optionOf = (c) => ({
  value: c.costingId,
  label: (
    <Space orientation="vertical" size={0}>
      <Text strong>{c.costingId}</Text>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {[c.styleNo, c.buyerName, c.garmentName].filter(Boolean).join(' · ') || '—'}
      </Text>
    </Space>
  ),
});

/**
 * "Copy Trims from Existing Costing": picks another costing sheet, reads only its trim rows and
 * puts them into this sheet's unsaved state in one APPLY_ROWS dispatch (undoable). The sheet's
 * own save stores them under this costing; nothing is written to the source or saved here.
 */
export default function CopyTrimsPanel() {
  const { message } = App.useApp();
  const { sheet, dispatch, meta, header } = useSheet();
  const [text, setText] = useState('');
  const [options, setOptions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null); // { copied, source, step: 'choose' | 'duplicates', rule }
  const searchSeq = useRef(0);

  // Debounced (400 ms) search by costing number, style, buyer or description
  useEffect(() => {
    const term = text.trim();
    if (term.length < 2) return undefined;
    const seq = ++searchSeq.current;
    const timer = setTimeout(() => {
      searchCostSheets({ search: term, page: 0, size: 10 })
        .then((r) => { if (seq === searchSeq.current) setOptions(r.content.map(optionOf)); })
        .catch(() => { if (seq === searchSeq.current) setOptions([]); });
    }, 400);
    return () => clearTimeout(timer);
  }, [text]);

  const hasTrims = useMemo(() => TRIM_SECTIONS.some((k) => sheet.sections[k].length > 0), [sheet.sections]);

  // Same editability as the rest of the sheet: a new or Draft/Rejected sheet; not Final or Approved
  if (meta.status && !EDITABLE_STATUSES.includes(meta.status)) return null;

  const currencyNote = (source, copied) => (
    copied.localTrim?.length && source.currency && header.currency && source.currency !== header.currency
      ? ` Prices were copied as-is in ${source.currency}; this sheet is in ${header.currency}, so review the local trim costs.`
      : ''
  );

  const apply = ({ mode, source, copied, rule }) => {
    try {
      const rows = buildApplyRows({ mode, current: sheet.sections, copied, rule });
      dispatch({ type: 'APPLY_ROWS', mode: 'replace', rows });
      const n = countRows(rows);
      message.success(`Trims copied from ${source.costingId} (${n} row${n === 1 ? '' : 's'} in the trims section).${currencyNote(source, copied)}`);
      setText('');
    } catch (e) {
      message.error(`Trims could not be copied; nothing was changed. ${e?.message || ''}`.trim());
    } finally {
      setPending(null);
    }
  };

  const copy = async () => {
    const id = text.trim();
    if (!id) { message.warning('Select or enter a source costing ID to copy trims from.'); return; }
    setBusy(true);
    try {
      let source;
      try {
        source = await getCostSheetByCostingId(id, { silent: true });
      } catch (e) {
        const status = e?.response?.status;
        if (status === 404 || status === 403 || status === 400) { message.error('Invalid Costing ID: no accessible costing sheet found for it. Nothing was copied.'); return; }
        toastUnlessHandled(message, e, 'The source costing could not be read. Nothing was copied.');
        return;
      }
      const problem = sourceProblem(source, meta);
      if (problem) { message.error(problem); return; }
      const picked = pickTrims(source);
      if (countRows(picked) === 0) { message.warning('No trim items found in the selected costing sheet.'); return; }
      const copied = toNewRows(picked);
      if (!hasTrims) apply({ mode: 'replace', source, copied });
      else setPending({ source, copied, step: 'choose', rule: DUPLICATE_RULES.SKIP });
    } finally {
      setBusy(false);
    }
  };

  const choose = (mode) => {
    if (mode === 'replace') { apply({ mode, source: pending.source, copied: pending.copied }); return; }
    if (countDuplicates(sheet.sections, pending.copied) > 0) setPending({ ...pending, step: 'duplicates' });
    else apply({ mode, source: pending.source, copied: pending.copied, rule: DUPLICATE_RULES.SKIP });
  };

  const duplicateCount = pending ? countDuplicates(sheet.sections, pending.copied) : 0;
  const note = pending ? currencyNote(pending.source, pending.copied) : '';

  return (
    <div
      data-testid="copy-trims-panel"
      style={{ marginBottom: 12, padding: '8px 12px', border: '1px solid var(--border-color, #f0f0f0)', borderRadius: 8 }}
    >
      <Text strong style={{ display: 'block', marginBottom: 6 }}>Copy Trims from Existing Costing</Text>
      <Space wrap>
        <AutoComplete
          name="copyTrimsSourceCostingId" aria-label="Source Costing ID" style={{ width: 340 }} allowClear
          placeholder="Source Costing ID — search or type" value={text} options={options}
          onChange={setText} onClear={() => setOptions([])}
        />
        <Button name="copyTrimsButton" type="primary" icon={<CopyOutlined />} loading={busy} disabled={busy} onClick={copy}>
          Copy Trims
        </Button>
        <Button name="copyTrimsClear" disabled={busy || !text} onClick={() => { setText(''); setOptions([]); }}>Clear</Button>
      </Space>

      <Modal
        open={!!pending} title="Copy Trims from Existing Costing" onCancel={() => setPending(null)} destroyOnHidden
        footer={pending?.step === 'duplicates' ? (
          <Space>
            <Button onClick={() => setPending(null)}>Cancel</Button>
            <Button type="primary" onClick={() => apply({ mode: 'append', source: pending.source, copied: pending.copied, rule: pending.rule })}>
              Append Copied Trims
            </Button>
          </Space>
        ) : (
          <Space>
            <Button danger onClick={() => choose('replace')}>Replace Existing Trims</Button>
            <Button type="primary" onClick={() => choose('append')}>Append Copied Trims</Button>
            <Button onClick={() => setPending(null)}>Cancel</Button>
          </Space>
        )}
      >
        {pending?.step === 'duplicates' ? (
          <Space orientation="vertical" size={12}>
            <Alert type="warning" showIcon title={`${duplicateCount} copied trim${duplicateCount === 1 ? '' : 's'} already exist in this costing (same item and variant).`} />
            <Radio.Group
              name="copyTrimsDuplicateRule" value={pending.rule} onChange={(e) => setPending({ ...pending, rule: e.target.value })}
              options={[
                { value: DUPLICATE_RULES.SKIP, label: 'Skip duplicates' },
                { value: DUPLICATE_RULES.UPDATE, label: 'Update price on existing rows' },
                { value: DUPLICATE_RULES.ADD, label: 'Add as new rows anyway' },
              ]}
              orientation="vertical"
            />
          </Space>
        ) : (
          <Space orientation="vertical" size={8}>
            <Text>Trim items already exist in the current costing sheet. How would you like to proceed?</Text>
            <Text type="secondary">
              Replace keeps this sheet&apos;s consumption on rows that match the source; unmatched copied rows come in with empty consumption.
            </Text>
          </Space>
        )}
        {note && <Alert style={{ marginTop: 12 }} type="warning" showIcon title={note.trim()} />}
      </Modal>
    </div>
  );
}
