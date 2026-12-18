/** The landing of the visit that the server makes up for a lead from the form inside a Google ad (server/leadform.ts): they sent it without opening the site. */
export const GOOGLE_FORM = 'google-form';
/** "Came from" for such a lead, in the admin. */
export const fromGoogleForm = (campaign: string | null | undefined) => `The form inside your Google ad${campaign ? `, campaign "${campaign}"` : ''}. They never opened the site.`;
