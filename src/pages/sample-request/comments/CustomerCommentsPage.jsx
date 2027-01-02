import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { App, Card, Table, Tag, Typography, Skeleton, Space, Row, Col, Button } from 'antd';
import { CommentOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { searchSampleRequests, getSampleRequest } from '../../../services/sample-request/sampleRequestService';
import { hasPermission } from '../../../utils/permissions';
import { toastUnlessHandled } from '../../../utils/apiError';
import { SR_STATUS, getSrStatusLabel, getEffectiveBuyerApprovalDeadline } from '../../../utils/sampleRequestConstants';
import { SR_STATUS_CONFIG } from '../../../utils/statusConfig';
import { formatDate } from '../../../utils/formatters';
import PageHeader from '../../../components/PageHeader';
import SearchFilterBar from '../../../components/SearchFilterBar';
import EmptyState from '../../../components/EmptyState';
import StatusTag from '../../../components/StatusTag';
import RecordLink from '../../../components/RecordLink';
import ViewDialog from '../../../components/ViewDialog';
import { ActionButton } from '../../../components/buttons';
import useDebouncedSearch from '../../../hooks/useDebouncedSearch';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import useDraftSaveShortcut from '../useDraftSaveShortcut';
import FeedbackCapture from './FeedbackCapture';
import { feedbackStateOf } from './feedbackState';

const { Text } = Typography;

// The five statuses where customer comments are relevant (R2)
const COMMENT_STATUSES = [
  SR_STATUS.DISPATCHED, SR_STATUS.FEEDBACK_RECEIVED,
  SR_STATUS.APPROVED, SR_STATUS.REJECTED, SR_STATUS.REVISION_REQUIRED,
];
const EDITABLE_STATUSES = [SR_STATUS.DISPATCHED, SR_STATUS.FEEDBACK_RECEIVED];

const CLOSED_DIALOG = { open: false, id: null, srNo: null };

/** Customer Comments (R2) — buyer feedback captured per SR on its own page. */
const CustomerCommentsPage = () => {
  const { message, modal } = App.useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState([]);
  const { searchText, setSearchText, debouncedSearch } = useDebouncedSearch();
  const [statusFilter, setStatusFilter] = useState(undefined);
  // Deep link ?srId= opens that SR's dialog once (consumed in the effect below)
  const [dialog, setDialog] = useState(() => {
    const deepId = searchParams.get('srId');
    return deepId ? { open: true, id: Number(deepId), srNo: null } : CLOSED_DIALOG;
  });
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  // The capture form lives in the dialog body; its two actions are driven from
  // the footer through this ref, with the loading state owned here.
  const captureRef = useRef(null);
  const footerRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  // Comments typed, imported or attached in the dialog and not saved yet
  const [captureDirty, setCaptureDirty] = useState(false);
  useUnsavedChanges(dialog.open && captureDirty);

  const canUpdate = hasPermission('sample-comments', 'update');

  useEffect(() => {
    if (searchParams.get('srId')) setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Paged on the server over the comment statuses (U334): a client-side filter of the newest 100
  // requests lost every older sample still awaiting feedback.
  const [page, setPage] = useState({ current: 1, pageSize: 10 });
  const [total, setTotal] = useState(0);
  const [prevQuery, setPrevQuery] = useState({ debouncedSearch, statusFilter });
  if (prevQuery.debouncedSearch !== debouncedSearch || prevQuery.statusFilter !== statusFilter) {
    setPrevQuery({ debouncedSearch, statusFilter });
    setPage((p) => ({ ...p, current: 1 }));
  }

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: page.current - 1, size: page.pageSize };
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter) params.status = statusFilter;
      else params.statuses = COMMENT_STATUSES.join(',');
      const response = await searchSampleRequests(params);
      setData(response.content || []);
      setTotal(response.totalElements ?? (response.content || []).length);
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to load sample requests');
    } finally { setLoading(false); }
  }, [debouncedSearch, statusFilter, page, message]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Only the latest load may land: a request opened and closed within the round trip must not
  // overwrite the one opened after it (which would leave the dialog on its skeleton).
  const detailSeq = useRef(0);
  const loadDetail = useCallback(async (id) => {
    const seq = ++detailSeq.current;
    setDetailLoading(true);
    try {
      const record = await getSampleRequest(id);
      if (seq === detailSeq.current) setDetail(record);
    } catch (e) {
      if (seq !== detailSeq.current) return;
      toastUnlessHandled(message, e, 'Failed to load sample request');
      setDialog(CLOSED_DIALOG);
    } finally { if (seq === detailSeq.current) setDetailLoading(false); }
  }, [message]);

  useEffect(() => {
    if (dialog.open && dialog.id != null) loadDetail(dialog.id);
    // Closing (or opening another request) retires whatever is still in flight
    return () => { detailSeq.current += 1; };
  }, [dialog.open, dialog.id, loadDetail]);

  const openDialog = useCallback((record) => {
    setDialog({ open: true, id: record.id, srNo: record.srNo });
  }, []);

  const closeDialog = useCallback(() => {
    setDialog(CLOSED_DIALOG);
    setDetail(null);
    setSaving(false);
    setSavingDraft(false);
    setCaptureDirty(false);
  }, []);

  // A draft save answers with the request; adopting it keeps the next save on the version the
  // server holds now, rather than the one the dialog opened with.
  const adoptSaved = useCallback((updated) => {
    setDetail((prev) => (prev && updated?.id === prev.id ? updated : prev));
  }, []);

  // Close, the X, Esc and a click outside ask before unsaved comments are dropped
  const requestClose = useCallback(() => {
    if (!captureDirty) { closeDialog(); return; }
    modal.confirm({
      title: 'Discard changes?',
      content: 'The comments entered here are not saved and will be lost.',
      okText: 'Discard',
      okButtonProps: { danger: true },
      onOk: closeDialog,
    });
  }, [captureDirty, closeDialog, modal]);

  // Never render a previous SR's feedback while the next one loads
  const fresh = detail && detail.id === dialog.id ? detail : null;
  // Labelled by whether the decision closed the request, never by a decision a draft happens to hold
  const freshFeedback = fresh ? feedbackStateOf(fresh) : null;
  // Terminal SRs are read-only — the footer then offers Close only
  const feedbackEditable = Boolean(fresh && EDITABLE_STATUSES.includes(fresh.status) && canUpdate);

  const runSave = useCallback(async (which) => {
    const setBusy = which === 'draft' ? setSavingDraft : setSaving;
    setBusy(true);
    try {
      await (which === 'draft' ? captureRef.current?.saveDraft() : captureRef.current?.save());
    } finally { setBusy(false); }
  }, []);

  // Ctrl+S in the dialog saves a draft. The app-wide shortcut presses the dialog's primary
  // button, Save Comments, which records the buyer's decision and closes the request for good.
  useDraftSaveShortcut(() => { if (!saving && !savingDraft) runSave('draft'); }, {
    enabled: feedbackEditable,
    within: footerRef,
  });

  const statusOptions = useMemo(
    () => COMMENT_STATUSES.map((s) => ({ value: s, label: getSrStatusLabel(s) })),
    [],
  );

  const columns = useMemo(() => [
    {
      title: 'SR Number', dataIndex: 'srNo', key: 'srNo', fixed: 'left', width: 150,
      render: (text, record) => <RecordLink text={text} onClick={() => openDialog(record)} />,
    },
    {
      title: 'Order No', dataIndex: 'orderNo', key: 'orderNo', width: 150,
      render: (text) => <Text style={{ whiteSpace: 'nowrap' }}>{text}</Text>,
    },
    {
      title: 'Style No', dataIndex: 'styleNo', key: 'styleNo', width: 120,
      render: (text) => <Text strong>{text || '-'}</Text>,
    },
    { title: 'Buyer', dataIndex: 'buyerName', key: 'buyerName', width: 110, ellipsis: true },
    {
      title: 'Sample Type', dataIndex: 'sampleTypeName', key: 'sampleTypeName', width: 150,
      render: (name) => <Tag color="purple" style={{ whiteSpace: 'nowrap', marginInlineEnd: 0 }}>{name}</Tag>,
    },
    {
      // The buyer rules on each colour separately, so this is what says which
      // sample a decision is being recorded against.
      title: 'Colourway', dataIndex: 'colourName', key: 'colourName', width: 140,
      render: (v) => (v ? <Tag style={{ whiteSpace: 'nowrap', marginInlineEnd: 0 }}>{v}</Tag> : '—'),
    },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 175,
      render: (status) => (
        <span style={{ whiteSpace: 'nowrap' }}>
          <StatusTag status={status} config={SR_STATUS_CONFIG} getLabel={getSrStatusLabel} />
        </span>
      ),
    },
    {
      title: 'Buyer Deadline', key: 'buyerApprovalDeadline', width: 130,
      // The re-agreed date once there is one — what the buyer's window is actually measured against
      render: (_, record) => {
        const date = getEffectiveBuyerApprovalDeadline(record);
        return date ? formatDate(date) : <Text type="secondary">— not set —</Text>;
      },
    },
    {
      title: 'Feedback', key: 'feedback', width: 115,
      render: (_, record) => {
        // List rows carry feedbackState, not the feedback record (U335); a draft's decision is not a record
        const state = feedbackStateOf(record);
        if (state === 'RECORDED') {
          return <Tag color="green" style={{ whiteSpace: 'nowrap', marginInlineEnd: 0 }}>Recorded</Tag>;
        }
        if (state === 'DRAFT') {
          return <Tag color="gold" style={{ whiteSpace: 'nowrap', marginInlineEnd: 0 }}>Draft saved</Tag>;
        }
        return <Tag style={{ whiteSpace: 'nowrap', marginInlineEnd: 0 }}>Awaiting</Tag>;
      },
    },
    {
      title: 'Actions', key: 'actions', fixed: 'right', width: 80, align: 'center',
      // Row click opens the drawer — keep action clicks from bubbling into it
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, record) => (
        EDITABLE_STATUSES.includes(record.status) && canUpdate ? (
          <ActionButton
            action="custom"
            size="small"
            icon={<CommentOutlined />}
            tooltip="Record feedback"
            onClick={() => openDialog(record)}
          />
        ) : (
          <ActionButton action="view" size="small" tooltip="View feedback" onClick={() => openDialog(record)} />
        )
      ),
    },
  ], [openDialog, canUpdate]);

  return (
    <div className="animate-fade-in-up">
      <PageHeader
        title="Customer Comments"
        subtitle="Buyer feedback per sample request — captured once the sample is with the customer"
        style={{ position: 'sticky', top: 64, zIndex: 10 }}
      />

      <Card>
        <SearchFilterBar
          searchText={searchText}
          onSearchChange={(e) => setSearchText(e.target.value)}
          searchPlaceholder="Search SR No or Order No..."
          filters={[
            { type: 'select', span: { xs: 12, sm: 8, md: 5, lg: 4 }, props: { placeholder: 'Status', value: statusFilter, onChange: setStatusFilter, options: statusOptions } },
          ]}
          onRefresh={fetchData}
          style={{ marginBottom: 16 }}
        />

        <Table
          columns={columns}
          dataSource={data}
          loading={loading}
          rowKey="id"
          scroll={{ x: 1320 }}
          onRow={(record) => ({
            onClick: () => openDialog(record),
            style: { cursor: 'pointer' },
          })}
          pagination={{
            current: page.current,
            pageSize: page.pageSize,
            total,
            showTotal: (count) => `Total ${count} sample requests`,
            onChange: (current, pageSize) => setPage({ current: pageSize !== page.pageSize ? 1 : current, pageSize }),
          }}
          locale={{
            emptyText: (
              <EmptyState
                title="No sample requests awaiting feedback"
                description="Dispatched samples appear here once they are with the customer"
              />
            ),
          }}
        />
      </Card>

      <ViewDialog
        open={dialog.open}
        onClose={requestClose}
        width={1040}
        // No `loading` — ViewDialog would swap children for a generic blob and
        // the structured skeleton below would never paint
        hero={fresh ? {
          title: fresh.srNo,
          status: (
            <>
              <StatusTag status={fresh.status} config={SR_STATUS_CONFIG} getLabel={getSrStatusLabel} />
              {freshFeedback === 'RECORDED'
                ? <Tag color="green">Feedback recorded</Tag>
                : (freshFeedback === 'DRAFT' ? <Tag color="gold">Draft saved</Tag> : <Tag>Awaiting feedback</Tag>)}
            </>
          ),
          subtitle: [fresh.styleNo, fresh.garmentName, fresh.buyerName].filter(Boolean).join(' • '),
          highlight: { label: 'Sample Type', value: fresh.sampleTypeName },
        } : { title: `Customer Comments${dialog.srNo ? ` — ${dialog.srNo}` : ''}` }}
        footer={
          <div
            ref={footerRef}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              gap: 16, flexWrap: 'wrap', width: '100%',
            }}
          >
            {/* The consequence of the primary action, stated beside it */}
            <Text type="secondary" style={{ flex: 1, minWidth: 240, fontSize: 12 }}>
              {feedbackEditable
                ? 'Decisions are final — the SR closes at Approved / Rejected / Revision Required. A rejected sample is re-made by raising a revision from the closed SR.'
                : ''}
            </Text>
            <Space>
              <ActionButton action="close" text="Close" onClick={requestClose} />
              {feedbackEditable && (
                <>
                  <Button loading={savingDraft} onClick={() => runSave('draft')}>Save as Draft</Button>
                  <Button type="primary" loading={saving} onClick={() => runSave('final')}>Save Comments</Button>
                </>
              )}
            </Space>
          </div>
        }
      >
        {detailLoading || !fresh ? (
          <div>
            {/* SR summary strip */}
            <Skeleton active title={{ width: '40%' }} paragraph={{ rows: 2, width: ['100%', '60%'] }} style={{ marginBottom: 16 }} />
            {/* Importer card (Steps + dragger) */}
            <Card size="small" style={{ marginBottom: 16 }}>
              <Skeleton.Input active size="small" style={{ width: 180, marginBottom: 12 }} block={false} />
              <Skeleton active title={false} paragraph={{ rows: 3 }} />
            </Card>
            {/* Date / From / Decision */}
            <Row gutter={16}>
              {[1, 2, 3].map((i) => (
                <Col xs={24} sm={8} key={i} style={{ marginBottom: 16 }}>
                  <Skeleton.Input active size="small" style={{ width: 80, marginBottom: 8 }} block={false} />
                  <Skeleton.Input active block />
                </Col>
              ))}
            </Row>
            {/* Category comment textareas */}
            <Row gutter={16}>
              {[1, 2, 3, 4].map((i) => (
                <Col xs={24} sm={12} key={i} style={{ marginBottom: 16 }}>
                  <Skeleton.Input active size="small" style={{ width: 120, marginBottom: 8 }} block={false} />
                  <Skeleton.Input active block style={{ height: 54 }} />
                </Col>
              ))}
            </Row>
            {/* Additional comments — the save actions live in the dialog footer */}
            <Skeleton.Input active size="small" style={{ width: 140, marginBottom: 8 }} block={false} />
            <Skeleton.Input active block style={{ height: 80 }} />
          </div>
        ) : (
          <FeedbackCapture
            ref={captureRef}
            sr={fresh}
            canUpdate={canUpdate}
            onDirtyChange={setCaptureDirty}
            onSaved={adoptSaved}
            onChanged={fetchData}
            onClose={closeDialog}
          />
        )}
      </ViewDialog>
    </div>
  );
};

export default CustomerCommentsPage;
