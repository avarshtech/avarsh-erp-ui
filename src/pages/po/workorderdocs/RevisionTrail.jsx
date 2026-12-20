import { useMemo } from 'react';
import { Descriptions, Table, Typography } from 'antd';
import { formatDate } from '../../../utils/formatters';

const formatDateTime = (d) => formatDate(d, 'DD-MMM-YYYY HH:mm');

const changeColumns = [
  { title: 'Section', dataIndex: 'section', width: 110 },
  { title: 'What', dataIndex: 'label' },
  { title: 'Was', dataIndex: 'oldValue', width: 200, render: (v) => v ?? <Typography.Text type="secondary">(none)</Typography.Text> },
  { title: 'Now', dataIndex: 'newValue', width: 200, render: (v) => v ?? <Typography.Text type="secondary">(removed)</Typography.Text> },
];

/** The controlled values that changed against the issued revision (REV-04). */
export const ChangesTable = ({ changes = [], reason }) => {
  const rows = useMemo(() => changes.map((c, i) => ({ ...c, key: `${c.section}-${c.lineRef || ''}-${c.label}-${i}` })), [changes]);
  return (
    <>
      {reason && <Typography.Paragraph><strong>Reason for this revision:</strong> {reason}</Typography.Paragraph>}
      <Table size="small" rowKey="key" columns={changeColumns} dataSource={rows} pagination={false} scroll={{ y: 460 }}
        locale={{ emptyText: 'No controlled value changed' }} />
    </>
  );
};

const eventColumns = [
  { title: 'When', dataIndex: 'actedAt', width: 160, render: (d) => formatDateTime(d) },
  { title: 'Action', dataIndex: 'action', width: 170, render: (a, e) => e.stepLabel || a },
  { title: 'By', dataIndex: 'userName', width: 150 },
  { title: 'Detail', key: 'detail', render: (_, e) => [e.detail, e.comment].filter(Boolean).join(' · ') },
];

/** Who did what to the revision, in order (S7 trail), with the sign-offs on top. */
export const RevisionTrail = ({ revision }) => {
  const s = revision?.summary || {};
  const labels = revision?.signOffLabels || {};
  const rows = useMemo(() => (revision?.events || []).map((e, i) => ({ ...e, key: i })), [revision]);
  const signed = (name, at) => (name ? `${name}, ${formatDateTime(at)}` : '-');
  return (
    <>
      <Descriptions size="small" bordered column={2} style={{ marginBottom: 16 }} items={[
        { key: 'prepared', label: labels.prepared || 'Prepared by', children: signed(s.submittedByName || s.generatedByName, s.submittedAt || s.generatedAt) },
        revision?.checkStep && { key: 'checked', label: labels.checked || 'Checked by', children: signed(s.checkedByName, s.checkedAt) },
        { key: 'approved', label: labels.approved || 'Approved by', children: signed(s.approvedByName, s.approvedAt) },
        { key: 'issued', label: 'Issued', children: s.issuedAt ? `${signed(s.issuedByName, s.issuedAt)}${s.issuedToUnit ? ` to ${s.issuedToUnit}` : ''}` : '-' },
        { key: 'ack', label: 'Acknowledged', children: signed(s.acknowledgedByName, s.acknowledgedAt) },
        s.supersededAt && { key: 'sup', label: 'Superseded', children: formatDateTime(s.supersededAt) },
      ].filter(Boolean)} />
      <Table size="small" rowKey="key" columns={eventColumns} dataSource={rows} pagination={false} scroll={{ y: 380 }} />
    </>
  );
};
