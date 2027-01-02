/**
 * The exporter block every printed export document carries, composed from two sources, as the server's
 * ExporterBlocks composes the one a final invoice freezes:
 * - Company Profile (the organisation master): name, address, GSTIN, IEC, SWIFT, the bank block, the PAN and GST
 *   state code the references print, and the Authorised Signatory the invoice's signature block names (owner Q1,
 *   Export Docs Phase 7);
 * - the export settings (/export-docs/settings): AD code, LUT, REX, AEPC, star export house (owner, 2026-12-01).
 *
 * The browser's export masters, whose seeded demo values once filled the gaps, are retired.
 */
const SETTINGS_REFERENCES = ['adCode', 'lutNumber', 'lutValidTo', 'rexNumber', 'aepcRegnNo', 'starExportHouse'];

/** The signature block's name when Company Profile names no Authorised Signatory, as the print has always put it. */
export const DEFAULT_SIGNATORY = 'Authorised Signatory';

/** Who signs: Company Profile's Authorised Signatory, trimmed; the default when it names none or there is no profile. */
const signatoryOf = (org) => (typeof org?.authorisedSignatory === 'string' && org.authorisedSignatory.trim())
  || DEFAULT_SIGNATORY;

export const composeExporter = (org, settings) => {
  const references = Object.fromEntries(SETTINGS_REFERENCES.map((key) => [key, settings?.[key] || null]));
  const signatory = signatoryOf(org);

  // With no organisation record there is no address to print, and a lone
  // "IEC: ..." line would read as one. Leave the block empty and let the caller's
  // banner say why, rather than printing a fragment that looks like an address.
  if (!org?.organisationName) {
    return { ...references, signatory, name: null, country: 'INDIA', block: '', bankBlock: '' };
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
    ...org, ...fromProfile, ...references, signatory,
    name: org.organisationName, country: org.country || 'INDIA', block, bankBlock,
  };
};
