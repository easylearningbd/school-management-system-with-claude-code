// The school's own details on printouts (S-03 and later printable pages),
// until the website settings hold them (OQ-33). Plain data: client
// components print it too.

export type SchoolInfo = {
  name: string;
  /** Left out of a printout while empty. */
  address: string;
  /** A file under public/. */
  logo: string;
};

export const SCHOOL_INFO: SchoolInfo = {
  name: "Sunrise School",
  address: "",
  logo: "/brand/sunrise-school-logo.svg",
};
