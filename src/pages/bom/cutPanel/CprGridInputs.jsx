import { memo, useState } from 'react';
import { Button, Input, InputNumber, Tag, Tooltip, Typography } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { lineTotal, needsReason, processLabel, varianceOf } from '../../../utils/cutPanelCalc';
import { liveCell, useLiveLine } from './cprLiveLines';
import { CPR_WRN } from '../../../utils/cutPanelConstants';
import { formatCount } from '../../../utils/formatters';

const { Text } = Typography;
const EDITED = { background: 'color-mix(in srgb, var(--warning-color, #faad14) 18%, transparent)' };

/*
 * The grid's cells. The ones that show values a keystroke can change read the live line
 * (cprLiveLines) and are memoised, so only the edited line's cells render again (U054).
 */

/**
 * Seq of one line. It commits on blur or Enter: the grid sorts by sequence, so committing
 * per keystroke would move the row away from the caret mid-typing. Render it with a key
 * that includes the committed sequence, so a renumber resets the draft.
 */
export const SeqInput = memo(function SeqInput({ row, onSeq }) {
  const [draft, setDraft] = useState(row.sequenceNo);
  const commit = () => {
    if (draft >= 1 && draft !== row.sequenceNo) onSeq(row.key, draft);
    else setDraft(row.sequenceNo);
  };
  return (
    <InputNumber
      size="small" name={`seq-${row.key}`} aria-label={`${processLabel(row)} sequence`} min={1} max={99} precision={0} controls={false}
      value={draft} onChange={setDraft} onBlur={commit} onPressEnter={commit} style={{ width: 52 }}
    />
  );
});

/** Allow % of one line; read-only it is the figure itself. */
const AllowInput = memo(function AllowInput({ row, editable, onAllow }) {
  if (!editable) return Number(row.allowancePct).toFixed(2);
  return (
    <InputNumber
      size="small" name={`allow-${row.key}`} aria-label={`${processLabel(row)} allowance percent`} min={0} max={100} precision={2} controls={false}
      value={row.allowancePct} onChange={(v) => onAllow(row.key, v ?? 0)} style={{ width: 70 }}
    />
  );
});

/** One size cell: N/A without an order qty, amber where it differs from the calculation. */
const QtyInput = memo(function QtyInput({ row, size, idx, editable, onQty, focusNext }) {
  const cell = row.sizes[size] || { baseQty: 0, calculatedQty: 0, requiredQty: 0 };
  if (!(cell.baseQty > 0)) return <Text type="secondary" style={{ fontSize: 12 }}>N/A</Text>;
  const differs = Number(cell.requiredQty) !== cell.calculatedQty;
  const tip = differs ? `Calculated ${formatCount(cell.calculatedQty)}` : undefined;
  if (!editable) return <Tooltip title={tip}><span style={{ ...(differs && EDITED), padding: '0 4px' }}>{formatCount(cell.requiredQty)}</span></Tooltip>;
  return (
    <Tooltip title={tip}>
      <InputNumber
        id={`cpr-qty-${row.key}-${idx}`} name={`qty-${row.key}-${size}`} size="small" min={0} precision={0} controls={false}
        aria-label={`${row.colorName} ${row.panelName} ${processLabel(row)} ${size} quantity`}
        value={cell.requiredQty} onChange={(v) => onQty(row.key, size, v)}
        onPressEnter={() => focusNext(row.key, idx)} style={{ width: 72, ...(differs && EDITED) }}
      />
    </Tooltip>
  );
});

/** Reason for a line that deviates (a dash otherwise); the tooltip says why one is needed. */
const ReasonInput = memo(function ReasonInput({ row, orderAllowancePct, editable, onReason }) {
  if (!needsReason(row, orderAllowancePct)) return <Text type="secondary">—</Text>;
  const v = varianceOf(row);
  const why = [v > 0 && `${CPR_WRN.WRN_01} (+${formatCount(v)})`, v < 0 && `${CPR_WRN.WRN_02} (${formatCount(v)})`,
    Number(row.allowancePct) !== Number(orderAllowancePct) && CPR_WRN.WRN_04].filter(Boolean).join('; ');
  return editable
    ? <Tooltip title={why}><Input size="small" name={`reason-${row.key}`} aria-label={`Reason for ${processLabel(row)} variance`} placeholder="Reason required" status={row.varianceReason?.trim() ? undefined : 'warning'} value={row.varianceReason} maxLength={300} onChange={(e) => onReason(row.key, e.target.value)} /></Tooltip>
    : <Tooltip title={why}><Text>{row.varianceReason || '—'}</Text></Tooltip>;
});

export const RemoveButton = memo(function RemoveButton({ row, onRemove }) {
  return <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label={`Remove ${processLabel(row)} line`} onClick={() => onRemove(row.key)} />;
});

export const AllowCell = liveCell(AllowInput);
export const QtyCell = liveCell(QtyInput);
export const ReasonCell = liveCell(ReasonInput);

/** Process name, flagged where a quantity was edited by hand. */
export const ProcessCell = ({ row }) => {
  const line = useLiveLine(row);
  return <span>{processLabel(line)} {line.isManualOverride && <Tag color="warning" style={{ marginLeft: 4 }}>Edited</Tag>}</span>;
};

export const LineTotalCell = ({ row }) => <strong>{formatCount(lineTotal(useLiveLine(row)))}</strong>;
