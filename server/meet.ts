/**
 * Google Meet links and transcripts, once Alex has granted access (docs/redesign/BOOKING.md, "Google Calendar, Meet and transcripts"). Until then this is a stub: every call
 * returns null, nothing leaves the server, and the booking uses the link from the booking settings, a link Alex pastes into the event, or the phone.
 *
 * The plan, for whoever connects it (nothing here needs changing elsewhere):
 * - GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel, and a refresh token from Alex's one-time grant at /api/google/callback, kept in settings under 'google' (never in the repo).
 * - createMeeting: Calendar API events.insert on Alex's primary calendar with conferenceData.createRequest (hangoutsMeet) and conferenceDataVersion=1, the client as a guest
 *   with sendUpdates=none (our own email goes out), then Meet API spaces.patch with config.artifactConfig.transcriptionConfig.autoTranscriptionGeneration ON.
 * - fetchTranscript: Meet API conferenceRecords.list filtered by the space, then conferenceRecords.transcripts.list and transcripts.entries.list, speaker names from participants.
 * - busyTimes: Calendar API freebusy.query for the next 7 days, merged into the free slots like busy_times.
 * Scopes: calendar.events, calendar.freebusy, meetings.space.settings, meetings.space.readonly. booking.ts and transcripts.ts only ever call the three functions below.
 */
export interface Meeting { link: string; /** Google's id of the calendar event and the Meet space, to find the transcript later. */ event: string; space: string }
export interface MeetProvider {
  ready(): boolean;
  createMeeting(o: { start: string; end: string; title: string; guest: string }): Promise<Meeting | null>;
  fetchTranscript(o: { space: string; start: string }): Promise<string | null>;
  busyTimes(from: string, to: string): Promise<{ start: number; end: number }[]>;
}

/** Nothing is connected yet: Alex's grant is missing. */
const none: MeetProvider = { ready: () => false, createMeeting: async () => null, fetchTranscript: async () => null, busyTimes: async () => [] };

let provider: MeetProvider = none;
export const meet = () => provider;
/** For a test, or for the real one once it exists. */
export const useMeet = (p: MeetProvider | null) => { provider = p ?? none; };
/** For the admin: whether links and transcripts come by themselves. */
export const meetState = () => (provider.ready() ? 'connected' : 'not connected');
