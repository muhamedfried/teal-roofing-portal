/** Company-wide settings shown in the app. Editable from Admin later. */
export const COMPANY = {
  reviewGoal: 500,
  /** Stand-in until the Google Business Profile is connected. */
  fiveStarReviews: 312,
  timeZone: "America/Chicago",
} as const;

/** Printed on invoices (from teal-roofing.com, Dec 2026). Change it here and new invoices use it. */
export const COMPANY_INFO = {
  name: "Teal Roofing LLC",
  street: "6706 NW Lawson Ln",
  cityLine: "Parkville, MO 64152",
  /** The two owners. Each shows with his own phone and email on every invoice. */
  owners: [
    { name: "Aiden Price", phone: "(816) 500-7797", email: "aiden@teal-roofing.com" },
    { name: "Brandon Hunter", phone: "(406) 916-0793", email: "brandon@teal-roofing.com" },
  ],
  website: "teal-roofing.com",
  /** Small copy of the logo for PDFs. */
  logo: "/brand/logo-invoice.png",
} as const;
