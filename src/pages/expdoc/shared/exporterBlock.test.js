// Node-only: the exporter block every export document prints (owner, 2026-12-01) — Company Profile's
// PAN and GST state code, the export settings' references, and never the masters' seeded demo values.
//   npx vitest run src/pages/expdoc/shared/exporterBlock.test.js
import { describe, test, expect } from 'vitest';
import { composeExporter } from './exporterBlock';

const ORG = {
  organisationName: 'Avarsh Apparels',
  addressLine1: '12 Mill Road',
  city: 'Tiruppur',
  state: 'Tamil Nadu',
  pincode: '641601',
  gstin: '33ABCDE1234F1Z5',
  iecNumber: '0412345678',
  swiftCode: 'SBININBB',
  pan: 'ABCDE1234F',
  stateCode: '33',
  bankName: 'State Bank',
};

// What an old seed left in the browser's masters: demo references beside the signatory
const DEMO_MASTERS = {
  iecNumber: 'AAACS1234F',
  panNumber: 'AAACS1234F',
  gstStateCode: '29',
  adCode: '6390004-1900001',
  lutNumber: 'AD330324000123X',
  swiftCode: 'UCBAINBB033',
  signatory: 'Authorised Signatory',
};

const SETTINGS = {
  adCode: '0510005',
  lutNumber: 'AD3311250012345',
  lutValidTo: '2027-03-31',
  rexNumber: null,
  aepcRegnNo: 'TN/999/2020',
  starExportHouse: null,
};

describe('composeExporter', () => {
  test('PAN, GST state code, IEC and SWIFT come from Company Profile, never from the seeded masters', () => {
    const exporter = composeExporter(ORG, DEMO_MASTERS, SETTINGS);
    expect(exporter.panNumber).toBe('ABCDE1234F');
    expect(exporter.gstStateCode).toBe('33');
    expect(exporter.iecNumber).toBe('0412345678');
    expect(exporter.swiftCode).toBe('SBININBB');
    expect(exporter.block).toContain('IEC: 0412345678');
    expect(exporter.bankBlock).toContain('SWIFT CODE: SBININBB');
  });

  test('the references come from the export settings, and an unset one prints as none', () => {
    const exporter = composeExporter(ORG, DEMO_MASTERS, SETTINGS);
    expect(exporter.adCode).toBe('0510005');
    expect(exporter.lutNumber).toBe('AD3311250012345');
    expect(exporter.aepcRegnNo).toBe('TN/999/2020');
    expect(exporter.rexNumber).toBeNull();
  });

  test('unreadable settings print the references blank, not the demo ones', () => {
    const exporter = composeExporter(ORG, DEMO_MASTERS, null);
    expect(exporter.adCode).toBeNull();
    expect(exporter.lutNumber).toBeNull();
  });

  test('what only the masters keep still prints', () => {
    expect(composeExporter(ORG, DEMO_MASTERS, SETTINGS).signatory).toBe('Authorised Signatory');
  });

  test('a profile with no PAN or state code prints neither, rather than a demo one', () => {
    const exporter = composeExporter({ ...ORG, pan: null, stateCode: null }, DEMO_MASTERS, SETTINGS);
    expect(exporter.panNumber).toBeNull();
    expect(exporter.gstStateCode).toBeNull();
  });

  test('no organisation record leaves the block empty but keeps the references', () => {
    const exporter = composeExporter(null, DEMO_MASTERS, SETTINGS);
    expect(exporter.block).toBe('');
    expect(exporter.name).toBeNull();
    expect(exporter.adCode).toBe('0510005');
    expect(exporter.panNumber).toBeUndefined();
  });
});
