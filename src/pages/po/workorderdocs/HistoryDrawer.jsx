import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Button, Drawer, Select, Space, Table, Tabs, Tag } from 'antd';
import StatusTag from '../../../components/StatusTag';
import { ChangesTable } from './RevisionTrail';
import {
  compareWoDocRevisions, getWoDocChangeFlags, getWoDocRevisions,
} from '../../../services/po/production/workOrderDocService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { formatDate } from '../../../utils/formatters';
import { WO_DOC_STATUS_CONFIG } from '../../../utils/statusConfig';
import { getWoRevStatusLabel, revLabel } from '../../../utils/workOrderDocConstants';

const at = (d) => (d ? formatDate(d, 'DD-MMM-YYYY HH:mm') : '');

/** S6: every revision of a document, two revisions compared, and the source changes that made it Outdated. */
const HistoryDrawer = ({ document: doc, initialTab = 'revisions', onClose, onOpenRevision }) => {
  const { message } = App.useApp();
  const [revisions, setRevisions] = useState([]);
  const [flags, setFlags] = useState([]);
  const [pair, setPair] = useState({ from: undefined, to: undefined });
  const [compare, setCompare] = useState(null);
  // mounted per open, so it starts loading
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!doc?.id) return undefined;
    let live = true;
    Promise.all([getWoDocRevisions(doc.id), getWoDocChangeFlags(doc.id)])
      .then(([revs, fl]) => {
        if (!live) return;
        setRevisions(revs || []);
        setFlags(fl || []);
        if ((revs || []).length > 1) setPair({ from: revs[1].id, to: revs[0].id });
      })
      .catch((e) => { if (live) toastUnlessHandled(message, e, 'Could not load the history'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [doc, message]);

  const runCompare = useCallback(async () => {
    try {
      setCompare(await compareWoDocRevisions(doc.id, pair.from, pair.to));
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not compare the revisions');
    }
  }, [doc, pair, message]);

  const options = useMemo(() => revisions.map((r) => ({ value: r.id, label: `${revLabel(r.revisionNo)} · ${getWoRevStatusLabel(r.status)}` })), [revisions]);

  const revColumns = useMemo(() => [
    { title: 'Revision', dataIndex: 'revisionNo', width: 90, render: revLabel },
    { title: 'Status', dataIndex: 'status', width: 140, align: 'center',
      render: (st) => <StatusTag status={st} config={WO_DOC_STATUS_CONFIG} getLabel={getWoRevStatusLabel} /> },
    { title: 'Reason', dataIndex: 'revisionReason', ellipsis: true },
    { title: 'Generated', key: 'gen', width: 190, render: (_, r) => `${r.generatedByName || ''} ${at(r.generatedAt)}` },
    { title: 'Approved', key: 'apr', width: 190, render: (_, r) => (r.approvedAt ? `${r.approvedByName || ''} ${at(r.approvedAt)}` : '') },
    { title: 'Issued', key: 'iss', width: 190, render: (_, r) => (r.issuedAt ? `${at(r.issuedAt)}${r.issuedToUnit ? ` · ${r.issuedToUnit}` : ''}` : '') },
    { title: '', key: 'open', width: 80, render: (_, r) => <Button size="small" onClick={() => onOpenRevision(r.id)}>Open</Button> },
  ], [onOpenRevision]);

  const flagColumns = useMemo(() => [
    { title: 'Detected', dataIndex: 'detectedAt', width: 150, render: at },
    { title: 'Section', dataIndex: 'section', width: 110 },
    { title: 'What', dataIndex: 'label' },
    { title: 'Issued value', dataIndex: 'oldValue', width: 180 },
    { title: 'Source now', dataIndex: 'newValue', width: 180 },
    { title: 'State', key: 'state', width: 110, render: (_, f) => (f.resolvedByRevisionId ? <Tag color="green">Resolved</Tag> : <Tag color="orange">Open</Tag>) },
  ], []);

  const items = [
    { key: 'revisions', label: `Revisions (${revisions.length})`,
      children: <Table size="small" rowKey="id" loading={loading} columns={revColumns} dataSource={revisions} pagination={false} /> },
    { key: 'compare', label: 'Compare', disabled: revisions.length < 2,
      children: (
        <>
          <Space wrap style={{ marginBottom: 12 }}>
            <Select name="compareFrom" aria-label="Older revision" style={{ width: 200 }} options={options} value={pair.from} onChange={(v) => setPair((p) => ({ ...p, from: v }))} />
            <span>against</span>
            <Select name="compareTo" aria-label="Newer revision" style={{ width: 200 }} options={options} value={pair.to} onChange={(v) => setPair((p) => ({ ...p, to: v }))} />
            <Button type="primary" disabled={!pair.from || !pair.to || pair.from === pair.to} onClick={runCompare}>Compare</Button>
          </Space>
          {compare && <ChangesTable changes={compare.changes} />}
        </>
      ) },
    { key: 'flags', label: `Source changes (${flags.filter((f) => !f.resolvedByRevisionId).length} open)`,
      children: <Table size="small" rowKey="id" columns={flagColumns} dataSource={flags} pagination={{ pageSize: 50 }} /> },
  ];

  return (
    <Drawer open={Boolean(doc)} onClose={onClose} size="80%" destroyOnHidden title={`${doc?.label || ''}: history`}>
      <Tabs items={items} defaultActiveKey={initialTab} />
    </Drawer>
  );
};

export default HistoryDrawer;
