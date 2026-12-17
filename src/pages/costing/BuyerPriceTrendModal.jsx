import { useState, useEffect, useMemo } from 'react';
import { App, Modal, Typography, Row, Col, Statistic, Table, Tag, Empty, Spin, Tooltip } from 'antd';
import { BarChartOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getBuyerPriceTrend } from '../../services/costing/costingService';
import { trendPricePerPiece, trendStats } from './costingPriceBasis';
import { toastUnlessHandled } from '../../utils/apiError';

const { Text } = Typography;

const BuyerPriceTrendModal = ({ open, onClose, buyerId, buyerName }) => {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState([]);

  useEffect(() => {
    if (!open || !buyerId) return undefined;
    // A late answer for an earlier opening (another buyer, maybe) is dropped; a failed load
    // shows nothing rather than the last buyer's trend.
    let ignore = false;
    setLoading(true);
    getBuyerPriceTrend(buyerId)
      .then((rows) => { if (!ignore) setData(rows); })
      .catch((e) => {
        if (ignore) return;
        setData([]);
        toastUnlessHandled(message, e, 'Failed to load price trend');
      })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [open, buyerId, message]);

  // In USD per piece once the trend carries each sheet's pricing unit; until then, as sent.
  const stats = useMemo(() => trendStats(data), [data]);
  const unit = stats?.perPiece ? ' / pc' : '';

  const columns = useMemo(() => [
    {
      title: 'Style #', dataIndex: 'styleNo', width: 130,
      render: (v) => <Text strong>{v || '-'}</Text>,
    },
    { title: 'Garment', dataIndex: 'garmentName', width: 150, ellipsis: true },
    { title: 'Season', dataIndex: 'season', width: 80 },
    {
      title: 'Date', dataIndex: 'date', width: 110,
      render: (v) => v ? dayjs(v).format('DD-MMM-YY') : '-',
    },
    { title: 'Type', dataIndex: 'costingType', width: 60, render: (v) => <Tag>{v || 'FOB'}</Tag> },
    {
      title: stats?.perPiece ? 'FOB Price (USD / piece)' : 'FOB Price (USD)', dataIndex: 'finalPriceUsd', width: 160,
      render: (v, record) => {
        const price = trendPricePerPiece(record);
        const maxPrice = stats?.max || 1;
        const pct = (price / maxPrice) * 100;
        // A dozen price shows per piece, beside the others; the tooltip keeps the price as quoted
        const quoted = record.pricingUnit === 'DOZEN' ? `$ ${(Number(v) || 0).toFixed(2)} per dozen` : `$ ${price.toFixed(2)}`;
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Text strong style={{ minWidth: 60 }}>$ {price.toFixed(2)}</Text>
            <Tooltip title={quoted}>
              <div style={{ flex: 1, height: 16, background: 'var(--bg-tertiary)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: price === stats?.min ? '#10b981' : price === stats?.max ? '#f59e0b' : '#6366f1', borderRadius: 4, transition: 'width 0.3s' }} />
              </div>
            </Tooltip>
          </div>
        );
      },
    },
  ], [stats]);

  return (
    <Modal
      title={<span><BarChartOutlined style={{ marginRight: 8, color: '#6366f1' }} />Buyer Price Trend — {buyerName || 'Buyer'}</span>}
      open={open}
      onCancel={onClose}
      footer={null}
      width={780}
      centered
      destroyOnHidden
      styles={{ body: { maxHeight: '70vh', overflowY: 'auto' } }}
    >
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
      ) : data.length === 0 ? (
        <Empty description="No approved or finalized cost sheets found for this buyer" />
      ) : (
        <>
          {stats && (
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={6}>
                <Statistic title={`Lowest FOB${unit}`} value={stats.min} prefix="$" precision={2} styles={{ content: { color: '#10b981', fontSize: 16 } }} />
              </Col>
              <Col span={6}>
                <Statistic title={`Average FOB${unit}`} value={stats.avg} prefix="$" precision={2} styles={{ content: { color: '#6366f1', fontSize: 16 } }} />
              </Col>
              <Col span={6}>
                <Statistic title={`Highest FOB${unit}`} value={stats.max} prefix="$" precision={2} styles={{ content: { color: '#f59e0b', fontSize: 16 } }} />
              </Col>
              <Col span={6}>
                <Statistic title="Cost Sheets" value={stats.count} styles={{ content: { fontSize: 16 } }} />
              </Col>
            </Row>
          )}
          <Table dataSource={data} columns={columns} pagination={false} size="small" rowKey="costingId" scroll={{ y: 400 }} />
        </>
      )}
    </Modal>
  );
};

export default BuyerPriceTrendModal;
