// Node-only: the exporter block every export document prints (owner, 2026-12-01; Export Docs Phase 7) — Company
// Profile's PAN, GST state code and Authorised Signatory, and the export settings' references, as the server's
// ExporterBlocks composes them.
//   npx vitest run src/pages/expdoc/shared/exporterBlock.test.js
import { describe, test, expect } from 'vitest';
import { composeExporter, DEFAULT_SIGNATORY } from './exporterBlock';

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
  authorisedSignatory: '  R. Kumar  ',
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
  test('PAN, GST state code, IEC and SWIFT come from Company Profile', () => {
    const exporter = composeExporter(ORG, SETTINGS);
    expect(exporter.panNumber).toBe('ABCDE1234F');
    expect(exporter.gstStateCode).toBe('33');
    expect(exporter.iecNumber).toBe('0412345678');
    expect(exporter.swiftCode).toBe('SBININBB');
    expect(exporter.block).toContain('IEC: 0412345678');
    expect(exporter.bankBlock).toContain('SWIFT CODE: SBININBB');
  });

  test('the references come from the export settings, and an unset one prints as none', () => {
    const exporter = composeExporter(ORG, SETTINGS);
    expect(exporter.adCode).toBe('0510005');
    expect(exporter.lutNumber).toBe('AD3311250012345');
    expect(exporter.aepcRegnNo).toBe('TN/999/2020');
    expect(exporter.rexNumber).toBeNull();
  });

  test('unreadable settings print the references blank', () => {
    const exporter = composeExporter(ORG, null);
    expect(exporter.adCode).toBeNull();
    expect(exporter.lutNumber).toBeNull();
  });

  test('the signatory is Company Profile\'s Authorised Signatory, trimmed (owner Q1)', () => {
    expect(composeExporter(ORG, SETTINGS).signatory).toBe('R. Kumar');
  });

  test('a profile naming no signatory, or none at all, signs as "Authorised Signatory", as the server does', () => {
    expect(DEFAULT_SIGNATORY).toBe('Authorised Signatory');
    expect(composeExporter({ ...ORG, authorisedSignatory: '   ' }, SETTINGS).signatory).toBe(DEFAULT_SIGNATORY);
    expect(composeExporter({ ...ORG, authorisedSignatory: null }, SETTINGS).signatory).toBe(DEFAULT_SIGNATORY);
    expect(composeExporter(null, SETTINGS).signatory).toBe(DEFAULT_SIGNATORY);
  });

  test('a profile with no PAN or state code prints neither', () => {
    const exporter = composeExporter({ ...ORG, pan: null, stateCode: null }, SETTINGS);
    expect(exporter.panNumber).toBeNull();
    expect(exporter.gstStateCode).toBeNull();
  });

  test('no organisation record leaves the block empty but keeps the references', () => {
    const exporter = composeExporter(null, SETTINGS);
    expect(exporter.block).toBe('');
    expect(exporter.name).toBeNull();
    expect(exporter.adCode).toBe('0510005');
    expect(exporter.panNumber).toBeUndefined();
  });

  test('nothing the retired masters held reaches the block: no declarations or invoice series of their own', () => {
    const exporter = composeExporter(ORG, SETTINGS);
    expect(exporter).not.toHaveProperty('declarations');
    expect(exporter).not.toHaveProperty('invoiceSeries');
  });
});
