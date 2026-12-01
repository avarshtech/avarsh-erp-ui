/**
 * The exporter block every printed export document carries, composed from three sources:
 * - Company Profile (the organisation master): name, address, GSTIN, IEC, SWIFT, the bank block, and the PAN
 *   and GST state code the references print;
 * - the export settings (/export-docs/settings): AD code, LUT, REX, AEPC, star export house (owner, 2026-12-01);
 * - the browser's export masters, for what neither keeps (the signatory).
 *
 * The masters' own copies of the statutory references are never printed: they were seeded demo values, among
 * them a GST state code that belonged to no real exporter.
 */
const STATUTORY = new Set([
  'iecNumber', 'panNumber', 'gstStateCode', 'swiftCode',
  'adCode', 'lutNumber', 'lutValidTo', 'rexNumber', 'aepcRegnNo', 'starExportHouse',
]);
const SETTINGS_REFERENCES = ['adCode', 'lutNumber', 'lutValidTo', 'rexNumber', 'aepcRegnNo', 'starExportHouse'];

const withoutStatutory = (extra) => Object.fromEntries(
  Object.entries(extra || {}).filter(([key]) => !STATUTORY.has(key)),
);

export const composeExporter = (org, mastersExtra, settings) => {
  const extra = withoutStatutory(mastersExtra);
  const references = Object.fromEntries(SETTINGS_REFERENCES.map((key) => [key, settings?.[key] || null]));

  // With no organisation record there is no address to print, and a lone
  // "IEC: ..." line would read as one. Leave the block empty and let the caller's
  // banner say why, rather than printing a fragment that looks like an address.
  if (!org?.organisationName) {
    return { ...extra, ...references, name: null, country: 'INDIA', block: '', bankBlock: '' };
  }

  const fromProfile = {
    iecNumber: org.iecNumber || null,
    swiftCode: org.swiftCode || null,
    panNumber: org.pan || null,
    gstStateCode: org.stateCode || null,
  };

  /*
   * The bank block, composed the same way the sampling module composes it. The
   * invoice renderer prints "Our Bankers" followed by `exporter.bankBlock`; without
   * this it printed the heading over nothing on every document.
   */
  const bankBlock = [
    org.bankName ? `${org.bankName}${org.bankBranch ? `, ${org.bankBranch}` : ''}` : null,
    org.bankAccountNumber ? `A/C NO: ${org.bankAccountNumber}` : null,
    org.bankIfscCode ? `IFSC: ${org.bankIfscCode}` : null,
    fromProfile.swiftCode ? `SWIFT CODE: ${fromProfile.swiftCode}` : null,
  ].filter(Boolean).join('\n');

  const block = [
    org.organisationName,
    [org.addressLine1, org.addressLine2].filter(Boolean).join(', '),
    [org.city, org.state, org.pincode].filter(Boolean).join(', '),
    org.gstin ? `GSTIN: ${org.gstin}` : null,
    fromProfile.iecNumber ? `IEC: ${fromProfile.iecNumber}` : null,
  ].filter(Boolean).join('\n');

  return {
    ...org, ...extra, ...fromProfile, ...references,
    name: org.organisationName, country: org.country || 'INDIA', block, bankBlock,
  };
};
