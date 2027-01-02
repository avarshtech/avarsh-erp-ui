import { Alert, Button, Card, Descriptions, Space, Tag, Tooltip } from 'antd';
import { HistoryOutlined, SafetyCertificateOutlined, WarningOutlined } from '@ant-design/icons';
import StatusTag from '../../../components/StatusTag';
import { formatDate } from '../../../utils/formatters';
import { hasPermission } from '../../../utils/permissions';
import { WO_DOC_STATUS_CONFIG } from '../../../utils/statusConfig';
import {
  WO_DOCS_KEY, WO_REV_STATUS, countBySeverity, getWoRevStatusLabel, revLabel,
} from '../../../utils/workOrderDocConstants';

const at = (d) => (d ? formatDate(d, 'DD-MMM-YYYY HH:mm') : '');

/**
 * One document on the workspace (S2): its issued revision, the revision in progress, the readiness of the live
 * data, whether the issued copy is outdated, and what can be done next.
 */
const WoDocCard = ({ label, card, findings = [], canSeeDrafts, onReadiness, onGenerate, onOpen, onHistory }) => {
  const current = card?.current;
  const working = card?.working;
  const counts = countBySeverity(findings);
  const canGenerate = hasPermission(WO_DOCS_KEY, 'add');
  const lockedDraft = working && working.status !== WO_REV_STATUS.DRAFT;
  const generateText = working ? `Refresh ${revLabel(working.revisionNo)} draft`
    : current ? `Generate ${revLabel(current.revisionNo + 1)}` : 'Generate Rev 00';

  return (
    <Card
      title={label}
      extra={card?.outdated && (
        <Tooltip title={`Sources changed since ${at(card.outdatedSince)}`}>
          <Tag color="orange" icon={<WarningOutlined />}>Outdated</Tag>
        </Tooltip>
      )}
      actions={[
        <Button key="ready" type="link" icon={<SafetyCertificateOutlined />} onClick={onReadiness}>
          Readiness {counts.BLOCK ? <Tag color="red" style={{ marginLeft: 6 }}>{counts.BLOCK} block</Tag> : null}
          {counts.WARN ? <Tag color="gold">{counts.WARN} warn</Tag> : null}
          {!counts.BLOCK && !counts.WARN ? <Tag color="green" style={{ marginLeft: 6 }}>Ready</Tag> : null}
        </Button>,
        <Button key="hist" type="link" icon={<HistoryOutlined />} disabled={!card} onClick={() => onHistory('revisions')}>History</Button>,
      ]}
    >
      {card?.outdated && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          title={`${card.openChangeFlags} source change(s) since ${revLabel(current?.revisionNo)} was issued`}
          action={<Button size="small" onClick={() => onHistory('flags')}>View</Button>} />
      )}
      <Descriptions size="small" column={1} bordered items={[
        { key: 'issued', label: 'Issued',
          children: current ? (
            <Space wrap>
              <Tag color="cyan">{revLabel(current.revisionNo)}</Tag>
              <span>{at(current.issuedAt)}{current.issuedToUnit ? ` · ${current.issuedToUnit}` : ''}</span>
              {current.acknowledgedAt ? <Tag color="green">Acknowledged</Tag> : <Tag>Not acknowledged</Tag>}
              <Button size="small" onClick={() => onOpen(current.id)}>Open</Button>
            </Space>
          ) : 'Not issued yet' },
        canSeeDrafts && { key: 'working', label: 'In progress',
          children: working ? (
            <Space wrap>
              <span>{revLabel(working.revisionNo)}</span>
              <StatusTag status={working.status} config={WO_DOC_STATUS_CONFIG} getLabel={getWoRevStatusLabel} />
              <span>{working.generatedByName} {at(working.generatedAt)}</span>
              <Button size="small" onClick={() => onOpen(working.id)}>Open</Button>
            </Space>
          ) : 'None' },
      ].filter(Boolean)} />
      {canGenerate && (
        <div style={{ marginTop: 12 }}>
          <Tooltip title={lockedDraft ? `${revLabel(working.revisionNo)} is ${getWoRevStatusLabel(working.status)}: withdraw it to change it` : undefined}>
            <Button type="primary" disabled={lockedDraft} onClick={onGenerate}>{generateText}</Button>
          </Tooltip>
        </div>
      )}
    </Card>
  );
};

export default WoDocCard;
