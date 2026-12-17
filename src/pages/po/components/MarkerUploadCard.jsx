import { Row, Col, Form, Input, Typography } from 'antd';
import FileUpload from '../../../components/FileUpload';
import { FormInputNumber } from '../../../components/form';

const { Text } = Typography;

/**
 * CAD marker upload + marker efficiency (PRD §4.1, Risk §13: manual entry is
 * primary, file import optional). The CAD consumption/pc itself is entered in the
 * consumption comparison panel. Must sit inside a Form.
 *
 * The picked file is handed to `onPick` and uploaded by the form once the PO is saved
 * (review U150); `markerFileUrl` keeps the file's name. `onDownload` is given when a
 * stored file can be fetched.
 */
const MarkerUploadCard = ({ disabled = false, onPick, onClear, onDownload }) => {
  const form = Form.useFormInstance();
  const fileName = Form.useWatch('markerFileUrl', form);

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} md={14}>
        <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 6 }}>CAD Marker File (optional)</Text>
        <FileUpload
          accept=".dxf,.plt,.csv,.pdf"
          hint="DXF, PLT, CSV or PDF · Max 10MB"
          fileName={fileName || null}
          disabled={disabled}
          onSelect={(file) => { form.setFieldValue('markerFileUrl', file.name); onPick?.(file); }}
          onRemove={() => { form.setFieldValue('markerFileUrl', null); onClear?.(); }}
          onDownload={onDownload}
          infoMessage="The file is uploaded when you save the PO."
        />
        <Form.Item name="markerFileUrl" hidden><Input /></Form.Item>
      </Col>
      <Col xs={24} md={10}>
        <Form.Item name="markerEfficiency" label="Marker Efficiency">
          <FormInputNumber variant="percentage" disabled={disabled} placeholder="Marker utilization %" />
        </Form.Item>
      </Col>
    </Row>
  );
};

export default MarkerUploadCard;
