/**
 * Site-wide settings. Change the name or domain here and every page title,
 * canonical URL, sitemap entry, schema block and the Excel file follow.
 */
export const SITE = {
  name: 'StatementXL',
  /** No trailing slash. Update when a custom domain is added. */
  url: 'https://statementxl.vercel.app',
  tagline: 'Bank statement PDF to Excel, privately in your browser',
  /** Shown on the privacy page as the grievance contact. Leave empty until a real inbox exists. */
  contactEmail: '',
  /** Google Search Console "HTML tag" verification code (content="..."), optional. */
  googleVerification: 'Q8B1G8Zj8wAXIpLs1yvc2FHw9HL7XyS1xF1MFRcKs1k',
  /** Bing Webmaster Tools msvalidate.01 code, optional. */
  bingVerification: '',
  /** Date the content last changed, ISO. Shown on pages and in the sitemap. */
  updated: '2026-12-10',
  locale: 'en_IN',
} as const;
