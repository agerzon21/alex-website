/** When Alex can talk, for the times an email suggests. Minutes since midnight in New York. `days` begins with Sunday. */
export interface Hours { days: boolean[]; week: [number, number]; weekend: [number, number] }
export const HOURS: Hours = { days: Array(7).fill(true), week: [18 * 60, 20 * 60], weekend: [10 * 60, 16 * 60] };
/** GET and POST /api/admin/talk: the hours, and the moments an email would suggest now. */
export interface Talk { hours: Hours; times: string[] }
/** "Tuesday, December 22 at 6:00 PM Eastern". Always with the day and the zone, because clients live anywhere. */
export const spoken = (t: string) => { const p = (o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleString('en-US', { ...o, timeZone: 'America/New_York' }); return `${p({ weekday: 'long', month: 'long', day: 'numeric' })} at ${p({ hour: 'numeric', minute: '2-digit' })} Eastern`; };
/** The times as a list for an email, or nothing. */
export const listed = (times?: string[]) => (times ?? []).map((t) => `- ${spoken(t)}`).join('\n');
