import { useMemo } from 'react';
import { Table, Tag, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { WO_SEVERITY_TAG } from '../../../utils/workOrderDocConstants';

const ORDER = { BLOCK: 0, WARN: 1, OFF: 2 };
const sectionLabel = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');

/** Readiness findings (S3): the rule, severity, what is wrong, where to fix it and any reason given to proceed. */
const FindingsTable = ({ findings = [], size = 'small' }) => {
  const rows = useMemo(() => [...findings]
    .sort((a, b) => (ORDER[a.severity] ?? 3) - (ORDER[b.severity] ?? 3) || String(a.rule).localeCompare(String(b.rule)))
    .map((f, i) => ({ ...f, key: `${f.rule}-${f.lineRef || ''}-${i}` })), [findings]);

  const columns = useMemo(() => [
    { title: 'Rule', dataIndex: 'rule', width: 80 },
    { title: 'Severity', dataIndex: 'severity', width: 95, align: 'center',
      render: (s) => <Tag color={WO_SEVERITY_TAG[s]?.color}>{WO_SEVERITY_TAG[s]?.label || s}</Tag> },
    { title: 'Section', dataIndex: 'section', width: 110, render: sectionLabel },
    { title: 'Finding', dataIndex: 'message',
      render: (m, f) => (
        <>
          <div>{m}</div>
          {f.reason && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Proceeding: {f.reason}{f.reasonBy ? ` (${f.reasonBy})` : ''}
            </Typography.Text>
          )}
        </>
      ) },
    { title: 'Fix in', key: 'fix', width: 150,
      render: (_, f) => (f.fixLink ? <Link to={f.fixLink} target="_blank" rel="noopener noreferrer">{f.fixModule || 'Open'}</Link> : f.fixModule) },
  ], []);

  return (
    <Table
      size={size}
      rowKey="key"
      columns={columns}
      dataSource={rows}
      pagination={false}
      scroll={{ y: 420 }}
      locale={{ emptyText: 'No findings: the document is ready' }}
    />
  );
};

export default FindingsTable;
