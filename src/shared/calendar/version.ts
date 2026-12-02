/**
 * The version of the date normalization in this module. Every release and every component
 * result records it (ADR 0002). Bump it whenever a date or elapsed-year rule changes what
 * `normalizeDate` or `yearCountEnvelope` returns, which is also whenever one of the policy
 * versions below changes: `AXIS_POLICY_ID`, `gregorian-v1`, `julian-v1`, or `hijri-v1`.
 */
export const NORMALIZER_VERSION = '1';
