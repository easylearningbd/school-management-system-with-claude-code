// What the fees setup pages share (A-43 Fees Group, A-44 Fees Type; PRD
// §4.3 Finance ▸ Fees). Pure: the forms, the server actions and the unit
// tests use the same rules and words. Names follow BR-G1 like every name +
// status table (lib/name-status.ts).

/** fees_group.description and fees_type.description are VARCHAR(500). */
export const FEES_DESCRIPTION_MAX = 500;

export const FEES_DESCRIPTION_TOO_LONG = `Description must be ${FEES_DESCRIPTION_MAX} characters or less`;

/** An empty Description or Code cell. */
export const NO_VALUE = "—";
