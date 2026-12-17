import { AD_WORK } from './ads';
import { VERO } from './numbers';

export type ProjectId = 'spysocial' | 'vero' | 'wellinhaled' | 'whathelped' | 'grumpyshib' | 'duotrackr' | 'neptolab';

export interface Project {
  id: ProjectId;
  name: string;
  /** Share of the stage. Priority is expressed here and nowhere else. */
  weight: number;
  color: string;
  line: string;
  /** The Story tab: its opening sentence, then paragraphs, one per line. */
  about: string;
  /** What there is to it, at a glance (Story.tsx): a name and one short line each. The third word begins a group, such as "2 games". */
  parts?: [name: string, text: string, group?: string][];
  /** The line after the parts, where there is room for it. */
  end?: string;
  /** What it does, in a few words each. The two big projects have features.ts instead. */
  made?: string[];
  /** [technology, what it is used for] */
  stack: [name: string, use: string][];
  /** Only numbers with a source; see docs/redesign/briefs. */
  stats?: [value: string, label: string][];
  note?: string;
  /** When work started, as a decimal year, and how to say it. */
  since: [at: number, label: string];
  url: string;
  host: string;
  /** Its own page on this site, for people who want to know how it was made. */
  story?: string;
}

const VERO_REST = 'It takes a couple from the first hello to the last photo.';
const VERO_FOR_ADS = `A photographer's website, and her whole office. ${VERO_REST}`;
const ALL: Project[] = [
  {
    id: 'spysocial', name: 'SpySocial', weight: 3, color: '#f39a1d',
    line: 'A party game where one friend is the spy.',
    about: 'Everyone knows the secret except the spy, who has to fake it. From that one idea came all of this.',
    parts: [
      ['Spy Talk', 'Ask about a secret place.', '2 games'], ['Spy Sketch', 'Draw a secret word together.'],
      ['Classic', 'Each spy is on their own.', '2 modes'], ['Spy Mafia', 'Spies share a secret chat.'],
      ['Friends', 'A room for 3 to 21.', '3 tables'], ['Online', 'Public tables of 4 or 8.'], ['Practice', 'Against computer agents.'],
      ['', 'Parties, Game Nights, achievements, trades, an agent to dress up, and packs by players.', '+ more'],
    ],
    end: 'Free to play on iPhone and Android, with no ads.',
    since: [2025.3, 'April 2025'],
    stack: [['React Native', 'one codebase for both phones'], ['Expo', 'fixes reach players in minutes'], ['Supabase', 'accounts, rooms and live sync'], ['Reanimated', 'motion that stays smooth mid-game'], ['RevenueCat', 'memberships in both stores'], ['i18next', 'ten languages'], ['Sentry', 'I hear about a crash right away'], ['OpenAI', 'translates the chat']],
    stats: [['2', 'games'], ['3 to 21', 'players'], ['251', 'places drawn'], ['10', 'languages'], ['5,300+', 'code updates']],
    url: 'https://www.spysocial.app', host: 'spysocial.app', story: '/work/spysocial',
  },
  {
    id: 'vero', name: 'Vero Photography', weight: 3, color: '#6f7f4e',
    line: "A wedding photographer's website that also runs her business.",
    about: `My wife's website, and her whole office. ${VERO_REST}`,
    parts: [['They ask', 'Their date and place land in her inbox.'], ['They sign', 'The booking fills in the contract.'], ['They pay', 'A retainer first, the rest later.'], ['The day', 'Place and contract are on her phone.'], ['The photos', 'A private gallery, with a link for family.']],
    end: 'No reply and no photo goes out before she says so.',
    since: [2025.27, 'April 2025'],
    stack: [['React', 'site, portal and admin in one'], ['Neon Postgres', 'bookings, payments, messages'], ['Google Drive', 'she keeps her own folders'], ['Stripe', 'card payments'], ['React PDF', 'the signed contracts'], ['Resend', 'email from her own domain'], ['OpenAI', 'summaries and reply drafts'], ['Sharp', 'each photo in the right size']],
    stats: [[VERO.photos, 'photos'], [VERO.contracts, 'contracts signed online'], [VERO.galleries, 'galleries delivered'], [VERO.updates, 'code updates']],
    note: 'Photography by Veronika Polbina. The clients and numbers in the pictures are made up.',
    url: 'https://vero.photography', host: 'vero.photography', story: '/photographers',
  },
  {
    id: 'wellinhaled', name: 'Well Inhaled', weight: 1.9, color: '#3a3580',
    line: 'Low- and no-nicotine vapes, compared by price, ingredients and real use.',
    about: 'It clears the air, and it sells nothing. Adults who already vape get four plain answers.',
    parts: [["What's in it?", 'Line by line, and who says so.'], ['How much is it?', 'The best price found, with its date.'], ['Is it any good?', 'Grades from two people who used it.'], ['Can I order it?', 'What stores may send to your state.']],
    end: 'The plan for later: send vapes to a lab and publish what is really inside.',
    since: [2026.94, 'December 2026'],
    made: ['Compares prices, shipping and fees included', 'Lists what the maker says is inside', 'Rates only what we have used ourselves', 'Grades the device and every flavor on its own', 'Shows what each state allows', 'Reads in nine languages'],
    stack: [['Next.js', 'fast pages and scheduled jobs'], ['Postgres', 'products, prices, ingredients'], ['Tailwind CSS', 'light and dark looks'], ['OpenAI', 'reads the photos of the box'], ['Vercel', 'hosting and photo storage'], ['Playwright', 'tests it the way a visitor would']],
    stats: [['6,327', 'flavors'], ['367', 'brands'], ['49', 'stores checked'], ['224', 'ingredients explained'], ['9', 'languages']],
    note: 'For adults 21 and over. Numbers from December 2026.',
    url: 'https://wellinhaled.com', host: 'wellinhaled.com', story: '/work/well-inhaled',
  },
  {
    id: 'whathelped', name: 'What Helped', weight: 1.9, color: '#0a7784',
    line: 'A private log of what you take and how you feel.',
    about: 'Who remembers how they felt before a change? This log does, for you and your doctor.',
    parts: [['Before', 'Paste in the notes you already have.'], ['A day', 'The dose and the feeling, on one screen.'], ['A month', 'The weeks before and after a change.'], ['A visit', 'A clear report for your doctor, to print.']],
    end: 'Without an account, your log stays on your device.',
    since: [2026.94, 'December 2026'],
    made: ['Logs a dose or a feeling in seconds', 'Compares the weeks before and after a change', 'Marks the day a dose really changed', 'Works offline, with no account', 'Prepares a report for your doctor', 'Keeps your log on your own device'],
    stack: [['React Native', 'web and phones from one codebase'], ['SQLite', 'the log lives on the device'], ['Supabase', 'optional sign-in and sync'], ['SVG charts', 'drawn for this app, not a library'], ['Service worker', 'opens without internet'], ['Zustand', 'screens that answer at once']],
    stats: [['0', 'trackers'], ['49', 'symptoms to pick from'], ['5', 'color themes'], ['4,500+', 'automated tests']],
    url: 'https://whathelped.app/?home', host: 'whathelped.app', story: '/work/what-helped',
  },
  {
    id: 'grumpyshib', name: 'GrumpyShib', weight: 1.05, color: '#7a5cf0',
    line: 'A grumpy dog with a soft heart.',
    about: "Why so grumpy? The world isn't fair, and this dog is tired of waiting. So he put on a cape.",
    parts: [['The token', 'Crypto, made for giving to good causes.'], ['ShibHope', 'Planned for fundraisers by anybody.'], ['#FellowShib', 'His pack, from around the world.'], ['GrumpyPaper', 'The whole plan, for anyone to read.']],
    end: 'I co-led development and ran the cloud infrastructure behind it.',
    since: [2021.4, '2021'],
    made: ['Explains the token and how to buy it', 'Supports charities, people and big projects', 'Shows where every share of the supply goes'],
    stack: [['React', 'the website'], ['TypeScript', 'fewer mistakes'], ['Chakra UI', 'the interface'], ['Blockchain', 'the token and its rules']],
    stats: [['2021', 'launched'], ['3', 'ways to give'], ['10%', 'of the supply for charity']],
    url: 'https://grumpyshib.com', host: 'grumpyshib.com',
  },
  {
    id: 'duotrackr', name: 'DuoTrackr', weight: 1.05, color: '#58b82c',
    line: 'The social side of Duolingo, handled.',
    about: 'Keeping up with friends on Duolingo takes time. So I gave the job to an owl.',
    parts: [['bot', 'Does the rounds and reports in Discord.'], ['dashboard', 'Sets the schedule, shows how it went.'], ['archive', 'Keeps posts the feed forgets.'], ['favorites', 'Checks the posts you mark for replies.'], ['in-doubt', 'Stops, so nobody gets unfollowed.']],
    end: 'The demo is open to everyone, with sample data and no account.',
    since: [2026.06, 'January 2026'],
    made: ['Finds learners likely to follow back', 'Checks a week later who did', 'Writes short comments for friends', 'Pauses when Duolingo says slow down'],
    stack: [['Next.js', 'the dashboard'], ['Supabase', 'accounts and data'], ['Python', 'the automation'], ['Discord.py', 'the bot'], ['TypeScript', 'fewer mistakes'], ['Tailwind CSS', 'the look']],
    stats: [['6', 'jobs, each on its own schedule'], ['30', 'commands in Discord'], ['10', 'languages']],
    url: 'https://duotrackr.com', host: 'duotrackr.com',
  },
  {
    id: 'neptolab', name: 'NeptoLab', weight: 1.05, color: '#0069b8',
    line: 'The company I run with a friend.',
    about: 'What do a party game, car parts and goat milk kefir have in common? One lab, and two friends behind it.',
    parts: [['Games', 'SpySocial, and a card game called Straza.'], ['Websites', 'OKSY-G for kefir, WCO Market for car parts.'], ['Tools', 'QiQ Social, for posting to 11+ platforms.'], ['Community', 'DuoTrackr for learners, GrumpyShib for giving.']],
    end: 'I helped build the company and its site. The rest is teamwork.',
    since: [2026.14, 'February 2026'],
    made: ['Builds websites, apps and automations', 'Shows a working demo first, for free', 'Runs its own products too'],
    stack: [['HTML', 'a light, fast site'], ['Tailwind CSS', 'the look'], ['JavaScript', 'the demos and the showcase']],
    stats: [['17', 'projects shipped'], ['5+', 'industries'], ['24 h', 'to a free demo']],
    url: 'https://neptolab.com', host: 'neptolab.com',
  },
];

/** The page that ads lead to shows only the work that fits the campaign. */
export const PROJECTS: Project[] = AD_WORK ? AD_WORK.map((id) => ({ ...ALL.find((p) => p.id === id)!, ...(id === 'vero' && { about: VERO_FOR_ADS }) })) : ALL;
/** Their signs, in public/worlds. */
export const ICONS: Record<ProjectId, string> = { spysocial: 'i-spy', vero: 'i-vero', wellinhaled: 'i-wellinhaled', whathelped: 'i-whathelped', grumpyshib: 'shiba', duotrackr: 'duotrackr', neptolab: 'neptolab' };
