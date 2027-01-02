import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, Button, Drawer, Space, Spin, Tabs, Typography } from 'antd';
import { DownloadOutlined, PrinterOutlined, ReloadOutlined } from '@ant-design/icons';
import PdfPane from './PdfPane';
import FindingsTable from './FindingsTable';
import StepModal from './StepModal';
import { ChangesTable, RevisionTrail } from './RevisionTrail';
import { ConsumptionOverrides, TrimImages } from './DraftEdits';
import StatusTag from '../../../components/StatusTag';
import { fetchWoDocPdf, getWoDocRevision } from '../../../services/po/production/workOrderDocService';
import { hasPermission } from '../../../utils/permissions';
import { toastUnlessHandled } from '../../../utils/apiError';
import { triggerBrowserDownload } from '../../../utils/download';
import { WO_DOC_STATUS_CONFIG } from '../../../utils/statusConfig';
import {
  STEP_LABEL, STEP_OPERATION, WO_DOCS_KEY, WO_DOC_TYPE, WO_DOC_TYPE_LABEL, WO_REV_STATUS, WO_SEVERITY,
  getWoRevStatusLabel, nextSteps, revLabel,
} from '../../../utils/workOrderDocConstants';

const can = (op) => hasPermission(WO_DOCS_KEY, op);
const PRIMARY = new Set(['submit', 'check', 'approve', 'issue', 'acknowledge']);

/**
 * One revision (S4, S5): its PDF as printed, the readiness it was generated with, what changed, the draft's
 * fabric consumption or trim images, the sign-offs and trail, and the workflow steps the user may take.
 */
const RevisionDrawer = ({ revisionId, defaultUnit, onClose, onChanged }) => {
  const { message } = App.useApp();
  const [revision, setRevision] = useState(null);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [step, setStep] = useState(null);
  const [busy, setBusy] = useState(null);
  const [tab, setTab] = useState('preview');
  const pdf = useRef(null);

  useEffect(() => {
    if (!revisionId) return undefined;
    let live = true;
    setLoading(true);
    getWoDocRevision(revisionId)
      .then((rev) => { if (live) setRevision(rev); })
      .catch((e) => { if (live) toastUnlessHandled(message, e, 'Could not open the revision'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [revisionId, message]);

  const adopt = useCallback((rev) => {
    setRevision(rev);
    setReloadKey((k) => k + 1);
    onChanged?.();
  }, [onChanged]);

  const s = revision?.summary;
  const isWop = s?.docType === WO_DOC_TYPE.WOP;
  const isDraft = s?.status === WO_REV_STATUS.DRAFT;
  const steps = useMemo(() => (s ? nextSteps(s.status, {
    checkStep: revision.checkStep, checked: Boolean(s.checkedAt), acknowledged: Boolean(s.acknowledgedAt),
  }).filter((st) => STEP_OPERATION[st].some(can)) : []), [s, revision]);
  const blocks = (revision?.readiness || []).filter((f) => f.severity === WO_SEVERITY.BLOCK).length;

  const run = useCallback(async (what, work) => {
    setBusy(what);
    try {
      await work();
    } catch (e) {
      toastUnlessHandled(message, e, 'The PDF could not be prepared');
    } finally {
      setBusy(null);
    }
  }, [message]);

  const download = () => run('download', async () => {
    triggerBrowserDownload(await fetchWoDocPdf(s.id, 'download'), revision.fileName || 'document.pdf');
  });
  const print = (mode) => {
    setTab('preview');
    return run(mode, () => pdf.current?.print(mode));
  };

  const tabs = revision ? [
    { key: 'preview', label: 'Preview', children: <PdfPane ref={pdf} revisionId={s.id} reloadKey={reloadKey} /> },
    { key: 'readiness', label: `Readiness (${revision.readiness?.length || 0})`, children: <FindingsTable findings={revision.readiness} /> },
    { key: 'changes', label: `Changes (${revision.changes?.length || 0})`, children: <ChangesTable changes={revision.changes} reason={s.revisionReason} /> },
    isWop
      ? { key: 'fabric', label: 'Fabric consumption', children: <ConsumptionOverrides revision={revision} editable={isDraft && can('override')} onChanged={adopt} /> }
      : { key: 'images', label: 'Trim images', children: <TrimImages revision={revision} editable={isDraft && can('update')} onChanged={adopt} /> },
    { key: 'trail', label: 'Sign-offs & trail', children: <RevisionTrail revision={revision} /> },
  ] : [];

  return (
    <Drawer
      open={Boolean(revisionId)}
      onClose={onClose}
      size="90%"
      destroyOnHidden
      title={s ? (
        <Space size={10} wrap>
          <Typography.Text strong>{WO_DOC_TYPE_LABEL[s.docType]} {revLabel(s.revisionNo)}</Typography.Text>
          <StatusTag status={s.status} config={WO_DOC_STATUS_CONFIG} getLabel={getWoRevStatusLabel} />
        </Space>
      ) : 'Revision'}
      extra={s && (
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={() => setReloadKey((k) => k + 1)}>Refresh preview</Button>
          <Button icon={<DownloadOutlined />} loading={busy === 'download'} onClick={download}>Download</Button>
          <Button icon={<PrinterOutlined />} loading={busy === 'print'} onClick={() => print('print')}>Print</Button>
          {s.status === WO_REV_STATUS.ISSUED && (
            <Button loading={busy === 'status'} onClick={() => print('status')}>Print with today&apos;s status</Button>
          )}
          {steps.map((st) => (
            <Button key={st} type={PRIMARY.has(st) ? 'primary' : 'default'} danger={st === 'reject'}
              disabled={st === 'submit' && blocks > 0} onClick={() => setStep(st)}>
              {STEP_LABEL[st]}
            </Button>
          ))}
        </Space>
      )}
    >
      {loading && !revision ? <Spin style={{ display: 'block', marginTop: 64 }} /> : (
        <>
          {isDraft && blocks > 0 && (
            <Alert type="error" showIcon style={{ marginBottom: 12 }}
              title={`${blocks} blocking finding(s): fix them at source and refresh the draft before submitting`} />
          )}
          {s?.status === WO_REV_STATUS.SUPERSEDED && (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }} title="Superseded: a later revision is current. This copy prints watermarked." />
          )}
          <Tabs items={tabs} activeKey={tab} onChange={setTab} />
        </>
      )}
      {step && (
        <StepModal step={step} revision={revision} defaultUnit={defaultUnit}
          onClose={() => setStep(null)} onDone={(rev) => { setStep(null); adopt(rev); }} />
      )}
    </Drawer>
  );
};

export default RevisionDrawer;
