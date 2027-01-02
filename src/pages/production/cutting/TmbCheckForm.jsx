import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Card, ConfigProvider, Space, Spin, Input, DatePicker, Descriptions, Alert, Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import { FormSelect } from '../../../components/form';
import useCuttingMasters from '../../../hooks/useCuttingMasters';
import useServerPicker from '../../../hooks/useServerPicker';
import {
  getTmbCheck, saveTmbCheck, listLayAudits, getCutPos, PICKER_SIZE,
} from '../../../services/production/cuttingService';
import { tmbRowInTolerance } from './tmbUtils';
import TmbCheckGrid from './TmbCheckGrid';
import { CUTTING, canSave } from '../shared/productionRights';
import { withRowKey, withRowKeys, withoutRowKeys } from '../shared/rowKeys';
import { toastUnlessHandled } from '../../../utils/apiError';
import { DATE_INPUT_FORMATS } from '../../../utils/uiConstants';

const layLabel = (l) => `${l.layRef} · ${l.markerNo || ''} · ${l.cuttingPoNo}`;
// The newest lays, then the server's matches for a Cut PO number typed, so an older lay can still be checked.
const fetchLays = (search) => listLayAudits({ search, size: PICKER_SIZE });

/** FR-04 — TMB check per lay: grouped TOP|MIDDLE|BOTTOM measurement grid. */
const TmbCheckForm = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [check, setCheck] = useState(null);
  const [cutPos, setCutPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Without the right to save it, a check opens read-only
  const readOnly = !canSave(CUTTING, !isEdit);
  const { threshold } = useCuttingMasters();
  const tolerance = threshold('TMB_TOLERANCE_CM', 0.5);

  useEffect(() => {
    setLoading(true);
    Promise.all([isEdit ? getTmbCheck(id) : Promise.resolve(null), getCutPos()])
      .then(([record, pos]) => {
        setCutPos(pos);
        setCheck(record ? { ...record, rows: withRowKeys(record.rows) } : {
          layAuditId: null, cuttingPoId: null, layNo: null, checkDate: dayjs().format('YYYY-MM-DD'),
          grain: '', approvedPattern: '', cuttingMc: '', qcSign: '', status: 'PENDING', rows: [],
        });
      })
      .catch((e) => toastUnlessHandled(message, e, 'Failed to load TMB check'))
      .finally(() => setLoading(false));
  }, [id, isEdit, message]);

  const po = useMemo(() => cutPos.find((p) => p.id === check?.cuttingPoId), [cutPos, check]);
  const failedRows = useMemo(() => (check ? check.rows.filter((r) => !tmbRowInTolerance(r, tolerance)) : []), [check, tolerance]);
  const patch = useCallback((p) => setCheck((prev) => ({ ...prev, ...p })), []);

  const lays = useServerPicker(fetchLays);
  // A saved check shows its own lay; a new one picks from the lays the server finds.
  const layOptions = useMemo(() => (isEdit && check
    ? [{ value: check.layAuditId, label: layLabel(check) }]
    : lays.rows.map((l) => ({ value: l.id, label: layLabel(l) }))), [isEdit, check, lays.rows]);

  const handleLaySelect = useCallback((layAuditId) => {
    const layRow = lays.rows.find((l) => l.id === layAuditId);
    patch({ layAuditId, cuttingPoId: layRow?.cuttingPoId, layNo: layRow?.layNo });
  }, [lays.rows, patch]);

  /**
   * The pass/fail verdict is the server's — it compares each row against the
   * tolerance. What is enforced here is the floor rule that a failing row must
   * carry a corrective action before anyone records the check.
   */
  const handleSave = async () => {
    if (!check.layAuditId) return message.warning('Select the lay being checked');
    if (!check.rows.length) return message.warning('Add at least one part/size row');
    if (failedRows.some((r) => !r.action || r.action === 'Accept')) {
      return message.error('Out-of-tolerance rows need a corrective action before the check can be recorded');
    }
    if (failedRows.length === 0 && !check.qcSign) return message.warning('QC sign is required to close the check');
    setSaving(true);
    try {
      const saved = await saveTmbCheck({ ...check, id: check.id, rows: withoutRowKeys(check.rows) });
      message.success(`TMB check for ${saved.layRef} saved as ${saved.status.toLowerCase()}`);
      navigate('/production/cutting?tab=tmb');
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to save TMB check');
    } finally { setSaving(false); }
  };

  if (loading || !check) return <div style={{ textAlign: 'center', padding: 80 }}><Spin /></div>;

  return (
    <div className="animate-fade-in-up">
      <PageHeader
        title={isEdit ? `TMB Check — Lay ${check.layNo}` : 'New TMB Check'}
        backPath="/production/cutting?tab=tmb"
        style={{ position: 'sticky', top: 64, zIndex: 10 }}
      >
        {!readOnly && <ActionButton action="save" text="Save Check" loading={saving} onClick={handleSave} />}
      </PageHeader>

      <ConfigProvider componentDisabled={readOnly}>
        <Card style={{ marginBottom: 16 }}>
          <Space size="large" wrap>
            <div style={{ minWidth: 260 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Lay (from Lay Audit)</div>
              <FormSelect value={check.layAuditId} style={{ width: 250 }} placeholder="Select audited lay" disabled={isEdit}
                options={layOptions} notFoundContent={lays.loading ? 'Loading lays…' : 'No lay matches: type its Cut PO number'}
                onSearch={lays.onSearch} onOpenChange={lays.onOpenChange}
                onChange={handleLaySelect} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Date</div>
              <DatePicker format={DATE_INPUT_FORMATS} allowClear={false} value={dayjs(check.checkDate)} onChange={(d) => patch({ checkDate: d.format('YYYY-MM-DD') })} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Direction / Grain</div>
              <Input value={check.grain} style={{ width: 140 }} onChange={(e) => patch({ grain: e.target.value })} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Approved Pattern</div>
              <Input value={check.approvedPattern} style={{ width: 180 }} onChange={(e) => patch({ approvedPattern: e.target.value })} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Cutting M/C</div>
              <Input value={check.cuttingMc} style={{ width: 150 }} onChange={(e) => patch({ cuttingMc: e.target.value })} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>QC Sign</div>
              <Input value={check.qcSign} style={{ width: 140 }} placeholder="Inspector name" onChange={(e) => patch({ qcSign: e.target.value })} />
            </div>
          </Space>
          {po && (
            <Descriptions size="small" column={{ xs: 1, md: 4 }} style={{ marginTop: 16 }}
              items={[
                { key: 's', label: 'Style #', children: po.styleNo },
                { key: 'w', label: 'Order #', children: po.orderNo },
                { key: 'c', label: 'Color', children: po.color },
                { key: 'd', label: 'Description', children: po.description },
              ]} />
          )}
        </Card>

        {failedRows.length > 0 && (
          <Alert type="error" showIcon style={{ marginBottom: 16 }}
            title={`${failedRows.length} row(s) out of tolerance (±${tolerance} cm across Top/Middle/Bottom)`}
            description="Each failing row must carry a corrective action (Re-spread / Re-cut / Return to Cutting) before the check can be signed off." />
        )}

        <Card
          title="Part & Size Measurements (cm)"
          extra={(
            <Button icon={<PlusOutlined />} size="small"
              onClick={() => patch({ rows: [...check.rows, withRowKey({ part: null, size: null, top: null, middle: null, bottom: null, pcs: null, comment: 'OK', action: 'Accept' })] })}>
              Add Row
            </Button>
          )}
        >
          <TmbCheckGrid check={check} sizes={po?.sizes || []} onChange={setCheck} />
        </Card>
      </ConfigProvider>
    </div>
  );
};

export default TmbCheckForm;
