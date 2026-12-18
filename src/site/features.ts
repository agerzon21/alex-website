import { VERO } from './numbers';
import type { Glyph } from './Does';
import type { ProjectId } from './projects';

/**
 * What a project does, one part at a time. The list in the details, the devices beside it and the tour all read this.
 * Facts and pictures come from docs/redesign/briefs; names and numbers inside the pictures are made up.
 *
 * A picture is a file in /play, or one of: `flip:<screen>:<card>` turns a role card over, `film:<name>` plays a recording,
 * `then:<first>,<second>` shows two in a row, `roll:<name>` scrolls a long page.
 */
export interface Feature {
  /** The short name in the list. */
  name: string;
  title: string;
  text: string;
  facts: string[];
  /** On an iPhone, on an Android phone, in a browser window. */
  ios?: string; droid?: string; web?: string;
  /** Which part of a wide page a narrow window shows, in percent: 0 its left edge (the default), 50 its middle. */
  x?: number;
  /** Seconds on screen before the next one. */
  s?: number;
  /** The tour card's color. */
  c: string; dark?: boolean;
  /** Its glyph and the glyph's own color: on its button, under the devices and in the tour. */
  g: Glyph; k: string;
}

/** Said wherever a project's pictures show. */
export const WARN: Partial<Record<ProjectId, string>> = { wellinhaled: 'Contains nicotine. Nicotine is addictive. For adults 21 and over.' };

export const FEATURES: Partial<Record<ProjectId, Feature[]>> = {
  spysocial: [
    { name: 'Rooms', g: 'door', k: '#ffcf5a', title: 'A room in seconds', text: 'Friends join with a code, a link or a QR scan. Everyone plays on their own phone.', facts: ['3 to 21 players', 'iPhone and Android together'], ios: 'a-lobby', droid: 'b-lobby', c: '#fefaea' },
    { name: 'Secret roles', g: 'spy', k: '#ff7a75', title: 'One of them is the spy', text: 'Everyone gets the secret place, except one. Each phone only learns what its player may know.', facts: ['251 places, drawn for the game', 'Nothing to peek at'], ios: 'flip:a-table:local', droid: 'flip:b-table:spy', s: 5.5, c: '#ffcf5a' },
    { name: 'Live rounds', g: 'watch', k: '#86b4ff', title: 'Every phone in step', text: 'Turns, clock and chat match on every phone. Lose the signal, and you come back to the same game.', facts: ['Live on every phone', 'Drop out and rejoin'], ios: 'a-talk', droid: 'b-talk', c: '#2b1a10', dark: true },
    { name: 'Voting', g: 'ballot', k: '#c39bff', title: 'Vote, then find out', text: 'Everybody picks a suspect at the same time. Then the case is closed.', facts: ['Everyone votes at once', 'A reveal for every ending'], ios: 'a-vote', droid: 'film:caught', s: 7, c: '#d7263d', dark: true },
    { name: 'Drawing game', g: 'pencil', k: '#86d3a2', title: 'A second game, drawn together', text: 'Everyone adds to one picture. The spy never saw the word and has to fake it.', facts: ['One board, live', 'Pens, shapes and undo'], ios: 'film:draw', droid: 'b-fake', s: 6.4, c: '#fefaea' },
    { name: 'Play online', g: 'globe', k: '#5fd0e3', title: 'With friends or strangers', text: 'Find a public table of 4 or 8, or open a room of your own.', facts: ['A table at any time', 'Strangers only see a color'], ios: 'a-online', droid: 'b-private', c: '#4ea173', dark: true },
    { name: 'Levels and items', g: 'star', k: '#ffa64d', title: 'Reasons to come back', text: 'Play to earn levels and sealed files. Each file hides an item for your agent, and files are never sold.', facts: ['Odds shown before you open', 'Outfits, borders and winning moves'], ios: 'a-win', droid: 'then:b-open,b-item', c: '#8c1550', dark: true },
    { name: 'Ten languages', g: 'words', k: '#ff9ed0', title: 'Same table, your language', text: 'Each player sees the game in their own language. Members also get their chat translated.', facts: ['From English to Arabic', 'Right to left included'], ios: 'a-es', droid: 'b-ru', c: '#f39a1d' },
    { name: 'Safety', g: 'shield', k: '#b6e36c', title: 'The part nobody sees', text: 'Chat filters, reports, and separate Play Online tables for teens and adults. It takes real work, so we built that too.', facts: ['Every player can be reported', 'A person reads the reports'], web: 'w-safety', ios: 'a-safety', c: '#3768d4', dark: true },
    { name: 'Website and shop', g: 'bag', k: '#ffd6a5', title: 'More than an app', text: 'A website with news and guides, an archive of the rarest items, and a shop for the ones who got caught.', facts: ['In ten languages too', 'Shirts and hoodies'], web: 'roll:w-site', ios: 'a-shop', s: 10, c: '#fefaea' },
  ],
  vero: [
    { name: 'The opening', g: 'camera', k: '#b08d57', title: 'It opens like a camera', text: 'Her photo fills the screen. Scroll, and it turns out you were looking through her camera.', facts: ['Made for her, not a template', 'Smooth on phones too'], web: 'film:vcam', s: 8.6, c: '#1d1a17', dark: true },
    { name: 'Galleries', g: 'image', k: '#6f7f4e', title: 'Her photos come first', text: 'Each gallery opens on its own cover, like a magazine. She drops photos into a Google Drive folder, then picks which ones go public.', facts: [`${VERO.photos} photos in five galleries`, 'She keeps her own folders'], web: 'vw-gallery2', ios: 'va-gallery2', c: '#fdf9f0' },
    { name: 'Booking requests', g: 'date', k: '#b4664f', title: 'From visitor to client', text: 'The form asks for the session, the date and the place, and says what it takes to reserve the day.', facts: ['Every request lands in her inbox', 'A slider shows what the day comes to'], web: 'vw-contact', ios: 'va-contact', c: '#f1e8d7' },
    { name: 'Contracts', g: 'sign', k: '#4e6884', title: 'Signed with a finger', text: 'The right contract fills itself in from the booking. The client signs online, and both sides get the PDF.', facts: ['Six kinds of contract', 'A record of who signed and when'], web: 'film:sign', ios: 'va-contract', s: 9.2, c: '#fdf9f0' },
    { name: 'Client portal', g: 'key', k: '#87668c', title: 'Always one clear next step', text: 'Contract, retainer, event, balance, photos. Couples see where they are, and can pay by card.', facts: ['One private page per client', 'Card payments through Stripe'], web: 'vw-portal', ios: 'va-portal', c: '#f1e8d7' },
    { name: 'Photo delivery', g: 'heart', k: '#b9707a', title: 'The photos arrive there too', text: 'Clients mark their favorites, download everything and share a separate link with family.', facts: ['Hidden until she sends them', 'A link just for guests'], web: 'vw-photos', ios: 'va-photos', c: '#1d1a17', dark: true },
    { name: 'One inbox', g: 'inbox', k: '#4f8379', title: 'Every message in one place', text: 'Email, Instagram and the form arrive together. An assistant sums them up and drafts a reply. She edits it and sends it.', facts: ['Says what is still missing', 'Nothing goes out without her'], web: 'vw-inbox', c: '#fdf9f0' },
    { name: 'All bookings', g: 'list', k: '#7b6555', title: 'What needs her comes first', text: 'Her admin opens on today: who still has to sign, who still has to pay, and whose photos are due. Every booking in a list or a calendar.', facts: ['On her iPhone like an app', 'In English or Russian'], web: 'vw-clients', c: '#1d1a17', dark: true },
    { name: 'One booking', g: 'rings', k: '#a07d3c', title: 'One page per couple', text: 'Date, place, contract, payments and gallery belong together, so she types nothing twice.', facts: ['Every step at a glance', 'On her phone or her computer'], web: 'vw-booking', c: '#f1e8d7' },
    { name: 'Visitors', g: 'bars', k: '#5d8fa3', title: 'She can see what works', text: 'How many people came, what they looked at, and how many of them booked.', facts: ['Plain numbers, no jargon', 'From first visit to booking'], web: 'vw-visits', c: '#fdf9f0' },
  ],
  // Taken on the live sites on December 17, 2026. Well Inhaled: store names blurred, warnings about stores and brand photos left out. What Helped: its own demo with made-up data.
  wellinhaled: [
    { name: 'Compares prices, shipping and fees included', g: 'tag', k: '#f08a24', title: 'What it really costs', text: 'Every store it checks, cheapest first. Open one, and the price, the shipping and the fees add up to what you would pay.', facts: ['Each price with the date it was checked', 'Shipping and fees as their own bars'], web: 'film:if-prices', s: 6.6, c: '#f3f2fc' },
    { name: 'Lists what the maker says is inside', g: 'flask', k: '#e2447c', title: 'What is in it, line by line', text: 'The ingredients from the maker or the box, each with a level of concern. When a maker won\u2019t say, the page says so.', facts: ['A score from 1 to 10, by fixed rules', 'Gaps stay gaps'], web: 'iw-inside', c: '#3a3580', dark: true },
    { name: 'Rates only what we have used ourselves', g: 'star', k: '#3f9f4f', title: 'Rated by the two who used it', text: 'Alex and Vero rate only vapes they bought and used themselves. No maker or store gave them anything.', facts: ['No paid reviews', 'Two ratings, side by side'], web: 'iw-rated', c: '#f3f2fc' },
    { name: 'Grades the device and every flavor on its own', g: 'gauge', k: '#1d9a9a', title: 'All, Alex or Vero', text: 'Six grades for the device, three for every flavor. One switch shows both reviewers together, or each alone.', facts: ['Juice life, battery, value and more', 'Every flavor on its own card'], web: 'film:if-grades', s: 8.4, c: '#3a3580', dark: true },
    { name: 'Shows what each state allows', g: 'pin', k: '#4b56d6', title: 'What a store may send you', text: 'A map of the rules for stores, state by state. Pick one to see what it allows, with the date it was checked.', facts: ['All 50 states and D.C.', 'For shoppers, not legal advice'], web: 'film:if-states', s: 7.4, c: '#f3f2fc' },
    { name: 'Reads in ten languages', g: 'words', k: '#8a4fd6', title: 'The whole site, in your language', text: 'Pick a language and every page follows. Product names stay in English, so they can still be found in a store.', facts: ['Prepared ahead, so pages stay fast', 'From Spanish to Bengali'], web: 'film:if-langs', s: 6.2, c: '#3a3580', dark: true },
  ],
  whathelped: [
    { name: 'Logs a dose or a feeling in seconds', g: 'plus', k: '#0a7784', title: 'A few taps, then done', text: 'Tick the dose, rate how you feel from 0 to 10, and save. Last time\u2019s amounts are already there.', facts: ['Your own items and units', 'Undo right after saving'], web: 'film:hf-log', s: 11, c: '#eff7f8' },
    { name: 'Compares the weeks before and after a change', g: 'trend', k: '#2b7fd4', title: 'Before and after, side by side', text: 'Pick a change, and the two weeks before it stand next to the two weeks after. It says what else changed in those weeks.', facts: ['Shows what changed, not why', 'Too few ratings? It says so'], web: 'hw-compare', c: '#0a7784', dark: true },
    { name: 'Marks the day a dose really changed', g: 'marked', k: '#e0634f', title: 'Every change, numbered', text: 'Daily amounts on top, how you felt below, on the same dates. A new dose gets its mark once it has held for a few days.', facts: ['A day not logged stays a gap', 'Never counted as zero'], web: 'hw-marked', c: '#eff7f8' },
    { name: 'Works offline, with no account', g: 'offline', k: '#6a5ad6', title: 'No sign-up, no signal needed', text: 'Open it and start logging. Once it has been opened, it logs and draws its charts without a connection.', facts: ['Signing in is optional', 'Can go on the Home Screen'], web: 'hw-offline', c: '#0a7784', dark: true },
    { name: 'Prepares a report for your doctor', g: 'report', k: '#d98a12', title: 'Ready for the appointment', text: 'Pick the dates, and the log becomes a report with a one-page summary first. Print it or save it as a PDF.', facts: ['Room for your questions', 'Never sent anywhere by itself'], web: 'hw-report', c: '#eff7f8' },
    { name: 'Keeps your log on your own device', g: 'lock', k: '#2f9a5c', title: 'Private from the start', text: 'Without an account, the log stays on the device. Signing in adds a backup and the same log on your other devices.', facts: ['No ads, no trackers', 'Export or erase it any time'], web: 'hw-device', c: '#0a7784', dark: true },
  ],
  neptolab: [
    { name: 'A demo first', g: 'demo', k: '#12a0d4', title: 'A working demo in 24 hours', text: 'Say what you want built, and get something to click through, free, before any quote.', facts: ['Free, before any quote', 'Websites, apps and automations'], web: 'nw-home', x: 50, ios: 'na-home', c: '#eef5fb' },
    { name: 'How they work', g: 'list', k: '#4a4fd8', title: 'Four steps, one team', text: 'Plan, build, test, ship. AI does the repetitive work, and people make the calls.', facts: ['Tests on every change', 'Weeks instead of months'], web: 'nw-process', c: '#ffffff' },
    { name: 'Client work', g: 'image', k: '#0b76c6', title: 'Shipped for others', text: 'An online shop for car parts, a kefir maker, a wedding photographer. All live, on phones and computers.', facts: ['Shops and company sites', 'Made for phones too'], web: 'film:nf-work', x: 50, s: 8.6, c: '#0b2a4a', dark: true },
    { name: 'More hands', g: 'back', k: '#e07a1f', title: 'Engineers who join your team', text: 'For a company that needs more people: experienced engineers work inside your own team, employed by NeptoLab, so they stay.', facts: ['Ready in 1 to 2 weeks', 'Health insurance and paid time off'], web: 'nw-staff', ios: 'na-staff', c: '#fff6ec' },
    { name: 'Own products', g: 'box', k: '#7a5cf0', title: 'Products of its own', text: 'The same team builds and runs its own products: a private cloud, a posting tool, games and more.', facts: ['SpySocial and DuoTrackr too', 'Built the same way'], web: 'nw-products', x: 50, c: '#eef5fb' },
  ],
  duotrackr: [
    { name: 'Finds learners', g: 'search', k: '#6fce2f', title: 'Learners likely to follow back', text: "It looks through your followers' followers for active learners, and follows a few at a time.", facts: ['Only active learners', 'A few at a time'], web: 'film:df-find', s: 7, c: '#0b0f14', dark: true },
    { name: 'Its rules', g: 'gauge', k: '#45b4ff', title: 'Would it follow them?', text: 'Streak, XP, following and followers decide. Change the numbers, and it changes its mind.', facts: ['Rules you can change', 'It checks back in 7 days'], web: 'film:df-rules', s: 8, c: '#1d6a35', dark: true },
    { name: 'Checks back', g: 'back', k: '#58b82c', title: 'Who followed back', text: 'A week later it checks who followed you too, and shows it in one picture.', facts: ['Followed back, waiting or not', 'On a phone too'], web: 'dw-follows', ios: 'da-follows', c: '#0b0f14', dark: true },
    { name: 'Cheers friends', g: 'chat', k: '#ffb020', title: 'A word for every streak', text: 'Streaks and badges get a short comment written for that post, and a reaction.', facts: ['In ten languages', 'Posts kept after the feed forgets'], web: 'dw-social', ios: 'da-social', c: '#0d3a4e', dark: true },
    { name: 'Its schedule', g: 'watch', k: '#ff6fae', title: 'Six jobs, each on its own clock', text: 'From every 15 minutes to once a week. When Duolingo says slow down, it waits.', facts: ['Each job on or off', '30 commands in Discord'], web: 'dw-tasks', c: '#0b0f14', dark: true },
    { name: 'Dashboard', g: 'bars', k: '#a78bfa', title: 'See how it went', text: 'Followers, comments and every job at a glance, on a phone or a big screen.', facts: ['A demo with sample data', 'No account needed'], web: 'dw-home', ios: 'da-home', c: '#1d6a35', dark: true },
  ],
  grumpyshib: [
    { name: 'The token', g: 'coin', k: '#f59f2a', title: 'A token made for kindness', text: 'The site says what GrumpyShiba is for, and shows how to buy it.', facts: ['Launched in 2021', 'On phones too'], web: 'gw-home', ios: 'ga-home', c: '#7a5cf0', dark: true },
    { name: 'Giving', g: 'heart', k: '#ff5c8a', title: 'Three ways to give', text: 'Charity funds, single people and big projects. Fundraisers by anybody were planned on ShibHope.', facts: ['Charity, donations, crowdfunding', 'Planned on ShibHope'], web: 'gw-giving', x: 50, c: '#fff4e0' },
    { name: 'The supply', g: 'pie', k: '#a07cff', title: 'Where every share goes', text: 'Most of it keeps trading easy. A tenth each goes to charity, donations and projects.', facts: ['10% for charity', 'One trillion in all'], web: 'gw-supply', x: 50, c: '#4b2fb8', dark: true },
  ],
};
