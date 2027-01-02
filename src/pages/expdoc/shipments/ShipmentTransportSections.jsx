import { useCallback, useRef, useState } from 'react';
import { Form, Select, Space, Spin, Typography } from 'antd';
import dayjs from 'dayjs';
import { FormSection, FormInput, FormSelect, FormDatePicker } from '../../../components/form';
import { COUNTRIES } from '../../../utils/countries';
import usePortOptions from './usePortOptions';

const { Text } = Typography;

// Every field is mandatory (the owner's rule, 2026-10-09) except the BL/AWB number and date,
// issued only once the cargo is loaded. The API refuses the same.
const required = (message) => [{ required: true, whitespace: true, message }];

// What each port may be for the mode (the API refuses the rest): a sea shipment loads at an Indian
// seaport or ICD and discharges at a seaport; air and courier use airports.
const loadingKinds = (mode) => (mode === 'SEA' ? ['SEA', 'ICD'] : ['AIR']);
const dischargeKinds = (mode) => (mode === 'SEA' ? ['SEA'] : ['AIR']);
const KIND_LABELS = { SEA: 'Seaport', AIR: 'Airport', ICD: 'ICD' };

const portsEmptyText = ({ loading, failed }) => {
  if (loading) return <Spin size="small" />;
  if (failed) return 'Ports could not be loaded';
  return 'No port matches: type a name or a code (INMAA1)';
};

const renderPort = ({ data }) => (
  <Space size={6}>
    <span>{data.label}</span>
    {data.kind && <Text type="secondary">{[KIND_LABELS[data.kind], data.country].filter(Boolean).join(' · ')}</Text>}
  </Space>
);

/**
 * A port from the catalogue (UN/LOCODE), searched on the server by name or code. `saved` is the
 * shipment's own port ({ id, label }); `legacyName` the name a shipment saved before the catalogue
 * keeps, shown under the field until a port is picked.
 */
const PortField = ({ name, label, kinds, country, saved, legacyName, message, tooltip, onPicked }) => {
  const form = Form.useFormInstance();
  const value = Form.useWatch(name, form);
  const ports = usePortOptions({ kinds, country, value, saved });
  return (
    <Form.Item
      name={name}
      label={label}
      tooltip={tooltip}
      rules={[{ required: true, message }]}
      extra={value == null && legacyName ? `Saved before the port list as "${legacyName}": select the port.` : undefined}
    >
      <FormSelect
        options={ports.options}
        loading={ports.loading}
        onSearch={ports.onSearch}
        onOpenChange={ports.onOpenChange}
        filterOption={false}
        optionRender={renderPort}
        onSelect={onPicked ? (_, option) => onPicked(option) : undefined}
        placeholder="Type a port name or code"
        notFoundContent={portsEmptyText(ports)}
      />
    </Form.Item>
  );
};

/** "Singapore (SGSIN)" → "Singapore": the place a port is named after. */
const placeOf = (portLabel) => String(portLabel || '').replace(/\s*\([A-Z0-9]+\)\s*$/, '').trim();
const countryNameOf = (iso2) => COUNTRIES.find((c) => c.iso2 === iso2)?.value || null;

/**
 * The final destination follows the port of discharge until the user writes their own: picking a port fills a
 * blank destination (or one this screen filled from the previous port), never one typed by hand.
 */
const useDestinationFromPort = () => {
  const form = Form.useFormInstance();
  const filled = useRef({});
  const [dischargeCountry, setDischargeCountry] = useState(null);
  const onDischargePicked = useCallback((option) => {
    const iso2 = option?.country || null;
    setDischargeCountry(iso2);
    const next = { finalDestination: placeOf(option?.label), countryOfFinalDestination: countryNameOf(iso2) };
    const patch = {};
    Object.entries(next).forEach(([field, value]) => {
      const current = String(form.getFieldValue(field) || '').trim();
      if (value && (!current || current === filled.current[field])) {
        patch[field] = value;
        filled.current[field] = value;
      }
    });
    if (Object.keys(patch).length) form.setFieldsValue(patch);
    // The warning below is re-read against the new port
    form.validateFields(['countryOfFinalDestination']).catch(() => {});
  }, [form]);
  return { dischargeCountry, onDischargePicked };
};

/**
 * Warns, without stopping the save, when the destination country is India while the cargo discharges abroad:
 * usually the buyer's Indian address carried over. A transhipment can name another foreign country freely.
 */
const destinationCountryRule = (dischargeCountry) => ({
  warningOnly: true,
  validator: (_, value) => (dischargeCountry && dischargeCountry !== 'IN' && /^\s*(india|in)\s*$/i.test(value || '')
    ? Promise.reject(new Error(`The port of discharge is in ${countryNameOf(dischargeCountry) || dischargeCountry}, but the destination country says India`))
    : Promise.resolve()),
});

/** The shipment's own port, as the picker keeps it among its options. */
const savedPort = (id, label) => (id != null ? { id, label } : null);

/** ETA may not fall before ETD. */
const etaRule = ({ getFieldValue }) => ({
  validator: (_, value) => {
    const etd = getFieldValue('etd');
    if (value && etd && dayjs(value).isBefore(dayjs(etd), 'day')) {
      return Promise.reject(new Error('ETA cannot be before ETD'));
    }
    return Promise.resolve();
  },
});

/**
 * A sea shipment travels in containers, so it needs at least one; air and courier have none.
 * The API's limits: at most 50 containers, each number at most 20 characters.
 */
const containersRule = ({ getFieldValue }) => ({
  validator: (_, value) => {
    const numbers = (value || []).map((c) => String(c).trim()).filter(Boolean);
    if (getFieldValue('mode') === 'SEA' && !numbers.length) {
      return Promise.reject(new Error('Enter the container number(s): a sea shipment travels in containers'));
    }
    if (numbers.length > 50) return Promise.reject(new Error('A shipment holds at most 50 containers'));
    if (numbers.some((c) => c.length > 20)) return Promise.reject(new Error('A container number has at most 20 characters'));
    return Promise.resolve();
  },
});

/**
 * The shipment's routing and its container / BL fields — rendered inside the shipment Form.
 * `mode` decides which ports are offered and whether containers are required; `record` is the
 * saved shipment, whose ports stay labelled (and a legacy one's old names shown).
 */
const ShipmentTransportSections = ({ mode, record }) => {
  const { dischargeCountry, onDischargePicked } = useDestinationFromPort();
  return (
    <>
      <FormSection title="Routing" columns={3}>
        <Form.Item name="preCarriageBy" label="Pre-carriage by" rules={required('Enter the pre-carriage')}>
          <FormInput placeholder="ROAD" maxLength={30} />
        </Form.Item>
        <Form.Item name="placeOfReceipt" label="Place of receipt" rules={required('Enter the place of receipt')}>
          <FormInput placeholder="Tiruppur" maxLength={100} />
        </Form.Item>
        <Form.Item name="vesselFlightNo" label="Vessel / Flight No." rules={required('Enter the vessel or flight no.')}>
          <FormInput placeholder="MAERSK CHENNAI V.214W" maxLength={100} />
        </Form.Item>
        <PortField
          name="portOfLoadingId"
          label="Port of loading"
          tooltip={mode === 'SEA' ? 'An Indian seaport or ICD.' : 'An Indian airport.'}
          kinds={loadingKinds(mode)}
          country="IN"
          saved={savedPort(record?.portOfLoadingId, record?.portOfLoadingLabel)}
          legacyName={record && record.portOfLoadingId == null ? record.portOfLoadingName : null}
          message="Select the port of loading"
        />
        <PortField
          name="portOfDischargeId"
          label="Port of discharge"
          tooltip={mode === 'SEA' ? 'A seaport anywhere.' : 'An airport anywhere.'}
          kinds={dischargeKinds(mode)}
          saved={savedPort(record?.portOfDischargeId, record?.portOfDischargeLabel)}
          legacyName={record && record.portOfDischargeId == null ? record.portOfDischargeName : null}
          message="Select the port of discharge"
          onPicked={onDischargePicked}
        />
        <Form.Item name="finalDestination" label="Final destination" rules={required('Enter the final destination')}>
          <FormInput placeholder="Valkenswaard, Netherlands" maxLength={150} />
        </Form.Item>
        <Form.Item
          name="countryOfFinalDestination"
          label="Country of final destination"
          rules={[...required('Enter the country of final destination'), destinationCountryRule(dischargeCountry)]}
        >
          <FormInput placeholder="Netherlands" maxLength={100} />
        </Form.Item>
        <Form.Item name="etd" label="ETD" rules={[{ required: true, message: 'Enter the ETD' }]}>
          <FormDatePicker />
        </Form.Item>
        <Form.Item name="eta" label="ETA" dependencies={['etd']} rules={[{ required: true, message: 'Enter the ETA' }, etaRule]}>
          <FormDatePicker />
        </Form.Item>
      </FormSection>

      <FormSection title="Container & Documents" columns={4}>
        <Form.Item
          name="containerNos"
          label="Container No(s)"
          tooltip="Type a number and press Enter to add another. Needed for a sea shipment; air and courier have none."
          required={mode === 'SEA'}
          dependencies={['mode']}
          rules={[containersRule]}
        >
          <Select mode="tags" tokenSeparators={[',']} placeholder="MSKU7712345" open={false} suffixIcon={null} />
        </Form.Item>
        <Form.Item name="blAwbNo" label="BL / AWB No." tooltip="Issued once the cargo is loaded: fill it in then.">
          <FormInput maxLength={50} />
        </Form.Item>
        <Form.Item name="blAwbDate" label="BL / AWB date">
          <FormDatePicker />
        </Form.Item>
        <Form.Item name="forwarder" label="Forwarder" rules={required('Enter the forwarder')}>
          <FormInput maxLength={150} />
        </Form.Item>
      </FormSection>
    </>
  );
};

export default ShipmentTransportSections;
