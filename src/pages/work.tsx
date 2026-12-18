import type { Page } from './types';
import { Facts, Go, Part, Phone, Points, Show, Window } from './parts';

const DAY = '2026-12-16';

export const SPYSOCIAL: Page = {
  path: '/work/spysocial', name: 'SpySocial', kind: 'work', color: '#2f5fb3', project: 'spysocial', published: DAY, changed: '2026-12-17', about: ['SpySocial', 'https://www.spysocial.app'],
  title: 'How one person built SpySocial, a party game app',
  description: 'SpySocial is a party game for iPhone and Android with live rooms, two games and ten languages. What was built, what was hard, and what it does today.',
  image: '/shots/share-spysocial-2.jpg', imageAlt: 'SpySocial on two phones',
  tap: 'Live rooms, two games and ten languages. What was hard, and what it does today.',
  teaser: 'A party game, built by one person', h1: 'How one person built SpySocial, a live party game.',
  lead: <p>One friend is the spy, and everybody else has to find out who. One person designed and built the app, the server behind it, the website and the shop.</p>,
  actions: <><Go to="https://www.spysocial.app">See spysocial.app</Go></>, sideKind: 'phones',
  side: <><Phone src="/play/a-talk.webp" first alt="A round of SpySocial on an iPhone: one player asks a question, another answers, and the clock runs" /><Phone src="/play/b-fake.webp" first alt="The role card on an Android phone, with the words You're the Spy" /></>,
  body: <>
    <Facts list={[['2', 'games'], ['3 to 21', 'players in a private room'], ['10', 'languages'], ['251', 'places drawn for the cards'], ['5,300+', 'code updates since April 2025']]} />
    <Part h="The problem">
      <p>Games about bluffing are some of the most fun a group can have. But someone has to deal the secret cards, watch the clock, remember the rules and count the votes, and that person barely gets to play.</p>
      <p>SpySocial does that job. One friend opens a room, the others join with a code, a link or a QR scan, and each person plays on their own phone. Everyone gets the same secret place except the spy. You ask, you answer, you bluff, then you vote.</p>
    </Part>
    <Show k="trio" note="Opening a room, voting, and the result. All names are made up."><Phone src="/play/a-lobby.webp" alt="A private room filling up with six players" /><Phone src="/play/a-vote.webp" alt="Choosing a suspect while the vote runs" /><Phone src="/play/a-win.webp" alt="The end of a game: the Locals win, with the points each player earned" /></Show>
    <Part h="What was built">
      <p>Around the game there is a whole product:</p>
      <Points list={[
        ['Two games.', 'In Spy Talk the secret is a place. In Spy Sketch it is a word, and everybody adds to one shared drawing while the spy fakes along.'],
        ['Two modes.', "In Classic, the spies don't know each other. In Spy Mafia they see each other's names and share a secret chat."],
        ['Three kinds of tables.', 'A private room for 3 to 21 friends, a public table of four or eight, or practice against computer agents. At a public table, strangers only see each other as colors.'],
        ['Friends and parties.', 'Add a friend with a code. Members can start a party, and everyone in it goes to the same table.'],
        ['Game Nights.', 'For a special evening online, with titles you can only earn that night.'],
        ['Packs.', 'Themed sets of places and words: some free, some for members, some written by players. A person reads every player\'s pack before others can find it.'],
        ['Reasons to come back.', 'A hundred levels, achievements and titles, sealed files with items to collect, trades with friends, and an agent to dress up. The files are earned by playing and never sold, and their odds are shown.'],
        ['A membership.', 'It is optional, works on iPhone and Android, and opens the premium packs for the whole room.'],
        ['The part nobody sees.', 'Chat filters, reports that a person reads, and separate tables for teens and adults.'],
        ['Everything around it.', 'A website with news and guides in ten languages, and a shop for shirts and hoodies.'],
      ]} />
    </Part>
    <Show k="duo" note="Left: four people drew this, and one of them didn't know what it was. Right: a card in Spanish."><Phone src="/shots/spysocial-drawing-game.webp" alt="Spy Sketch: the finished drawing of a kangaroo, and the spy's last guess from a list of animals" /><Phone src="/play/a-es.webp" alt="The same role card in Spanish, showing an observatory" /></Show>
    <Part h="What was hard">
      <Points list={[
        ['Secrets that can\'t leak.', 'Hiding the role on the screen isn\'t enough. The server decides what each phone may know, and a phone never receives a secret it shouldn\'t show.'],
        ['Many phones, one moment.', 'Turns, clocks, votes and drawings have to match for everyone, on fast and slow connections. The server owns the clock, and the phones draw it.'],
        ['People drop out.', 'Phones lock and trains enter tunnels. You come back to the same game, with your card and the drawing as they were. If you don\'t, the game goes on.'],
        ['A slow connection that feels like suspense.', 'Turning over your card is a one-second scene. If the server is late, the room stays dark and the heartbeat goes on until the answer arrives.'],
      ]} />
    </Part>
    <Part h="What it does today">
      <p>SpySocial is live in the App Store and on Google Play, for ages 13 and up. It is free to download and play, with no ads. A typical round of Spy Sketch among friends takes about five minutes.</p>
      <p>English, Spanish and Russian are complete. The other seven languages are marked as beta in the app, because saying so is better than pretending.</p>
      <p>Small fixes reach players in minutes, without waiting for a store review. That is one reason to build apps this way.</p>
    </Part>
    <Part h="Built with">
      <p>React Native and Expo, so one codebase makes the iPhone and the Android app. Supabase for accounts, rooms and live sync. Reanimated for motion that stays smooth during a game. RevenueCat for the membership, i18next for the languages, and Sentry, which reports a crash right away.</p>
      <p>Thinking about an app of your own? Read <a href="/apps">what a small app costs when one person builds it</a>.</p>
    </Part>
  </>,
  end: 'What game, or what tool, do you have in mind?', next: ['/apps', '/work/what-helped', '/photographers'],
};

export const HELPED: Page = {
  path: '/work/what-helped', name: 'What Helped', kind: 'work', color: '#0a7784', project: 'whathelped', published: DAY, changed: DAY, about: ['What Helped', 'https://whathelped.app'],
  title: 'What Helped: a private log that works without an account',
  description: 'What Helped puts what you take and how you feel on the same days. How we built a health log with no account, no ads and no trackers that also works offline.',
  image: '/shots/share-what-helped-2.jpg', imageAlt: 'What Helped on two phones, with made-up data',
  tap: 'No account, no ads, no trackers, and it works offline. How it was built.',
  teaser: 'A private log that works offline', h1: 'What Helped: a private log that works without an account.',
  lead: <p>You write down what you took and how you felt. The app puts both on the same days, so you and your doctor can see what changed, and when.</p>,
  actions: <Go to="https://whathelped.app/?home">See whathelped.app</Go>, sideKind: 'phones',
  side: <><Phone src="/shots/what-helped-today.webp" first alt="The Today page of What Helped with two chapters, Medication A and magnesium. Made-up data" /><Phone src="/shots/what-helped-log-a-dose.webp" first alt="Logging a dose of magnesium. Made-up data" /></>,
  body: <>
    <Facts list={[['0', 'trackers and ads'], ['0', 'accounts needed'], ['49', 'symptoms and feelings to pick from'], ['5', 'color themes'], ['4,500+', 'automated tests']]} />
    <Part h="The problem">
      <p>Changing a medication raises a simple question: is it helping? Weeks later the answer is hard to remember. Notes on a phone don't add up totals, don't show a trend, and don't turn into something a doctor can read in five minutes.</p>
      <p>What Helped is for people who start, change or stop a medication or a supplement. They name their own items and units. The app has no opinion about what they take.</p>
    </Part>
    <Show k="trio" note="The weeks before and after a change, a month at a glance, and the short recap at night. All data is made up."><Phone src="/shots/what-helped-before-and-after.webp" alt="Headache and mood compared, two weeks before and after a change. Made-up data" /><Phone src="/shots/what-helped-calendar.webp" alt="A calendar of easier and harder days. Made-up data" /><Phone src="/shots/what-helped-night-recap.webp" alt="The night recap asks about headache, sleep and food. Made-up data" /></Show>
    <Part h="What was built">
      <Points list={[
        ['One screen for everything.', 'The dose and the feeling are logged together, with last time\'s amounts ready, so a usual entry takes a few taps.'],
        ['Before and after.', 'Pick a change, and the app puts up to two weeks before it next to up to two weeks after.'],
        ['A report for the doctor.', 'The same log becomes a clear report with a one-page summary first. You print it or save it yourself. The app never sends it anywhere on its own.'],
        ['Your old notes.', 'Paste notes from any app, and it reads the dates, doses and ratings. Unclear lines are marked, and nothing joins your log until you say so.'],
      ]} />
    </Part>
    <Part h="What was hard">
      <Points list={[
        ['Saying less.', 'The app shows what happened and when, not what caused it. If there are too few ratings to compare, it says so. A day without an entry is a gap, never a zero.'],
        ['No connection needed.', 'Every entry is saved on the device before anything else happens. The app opens, logs and shows its charts offline.'],
        ['Several devices, one log.', 'Two devices can be offline for days and change different things. The sync was tested with simulated devices that lose their connection, close tabs and get server errors.'],
        ['Numbers you can trust.', 'A second, separately written calculation works out the figures again, and the tests compare the two.'],
      ]} />
    </Part>
    <Part h="What it does today">
      <p>What Helped is live on the web and works on phones and computers. You can add it to your Home Screen, and after the first visit it opens without a connection.</p>
      <p>Without an account, your log is saved only on your device, and the app doesn't send it to anyone. Signing in is optional. It backs up your log and shows it on your other devices. You can export or delete everything.</p>
      <p>It is a personal record. It isn't a medical device and gives no medical advice.</p>
    </Part>
    <Part h="Built with">
      <p>React Native and Expo, with charts drawn for this app. The log lives in the browser's own storage, a service worker opens the site offline, and Supabase does the optional sign-in and sync.</p>
      <p>Do you need something that keeps private things private? Tell us who it is for, and we'll work out what it should never store.</p>
    </Part>
  </>,
  end: 'What should yours keep track of?', next: ['/work/spysocial', '/apps', '/yours'],
};

export const INHALED: Page = {
  path: '/work/well-inhaled', name: 'Well Inhaled', kind: 'work', color: '#3a3580', project: 'wellinhaled', published: DAY, changed: DAY, about: ['Well Inhaled', 'https://wellinhaled.com'],
  title: 'Well Inhaled: a comparison site built on 7,000 products',
  description: 'How we built a site that collects thousands of facts, says who claims what, and lets adults compare low- and no-nicotine vapes. For adults 21 and over.',
  image: '/shots/share-well-inhaled-2.jpg', imageAlt: 'The home page of Well Inhaled',
  tap: 'How we made thousands of small facts easy to compare. For adults 21 and over.',
  teaser: 'Thousands of facts, easy to compare', h1: 'Well Inhaled: thousands of small facts, made easy to compare.',
  lead: <><p>What is in a vape, how it rates, and where the best price was found. A site for adults who already vape and want to know what they are buying.</p><p className="fine">For adults 21 and over. Nicotine is addictive.</p></>,
  actions: <Go to="https://wellinhaled.com">See wellinhaled.com</Go>, sideKind: 'win',
  side: <><Window host="wellinhaled.com" src="/shots/well-inhaled-home.webp" first alt="The home page of Well Inhaled: low- and no-nicotine vapes, compared, with a search field" /><Phone src="/shots/well-inhaled-home-phone.webp" first alt="The same page on a phone" /></>,
  body: <>
    <Facts list={[['7,009', 'products'], ['367', 'brands'], ['49', 'stores checked'], ['224', 'ingredients explained'], ['10', 'languages']]} />
    <Part h="The problem">
      <p>These products are surprisingly hard to compare. Stores mix weak ones with strong ones. "0%" can rest on nothing more than a store's word. A label can say "flavors" and stop there. Prices differ from store to store, and what may be shipped depends on the state.</p>
      <p>The site sells nothing, has no ads or sponsors, and earns no commissions today. It isn't there to encourage anybody. It is there so adults know what they are buying.</p>
    </Part>
    <Show k="win" note="A label with four lines, and the thirteen ingredients of a typical recipe behind it."><Window host="wellinhaled.com/whats-in-flavors" src="/shots/well-inhaled-ingredients.webp" alt="A page that shows how the word flavors on a label can stand for many ingredients" /></Show>
    <Part h="What was built">
      <Points list={[
        ['One page per product.', 'Strength, liquid, battery, the ingredient list line by line, ratings, and the prices at every store the site knows, shipping and fees included.'],
        ['It says who said so.', 'A lab, the maker, or only a store. When sources disagree, the page says they disagree instead of picking a side.'],
        ['Gaps stay gaps.', 'If no ingredient list was found, there is no score, and the page says so.'],
        ['Rules do the scoring.', 'The ingredient score is arithmetic. Every list starts at 10, points only come off, and the page shows each deduction. AI helps read boxes and find sources. It never sets a score.'],
        ['A map of state rules.', 'Visitors pick their state and see what the rules for shoppers are, with the date they were checked.'],
      ]} />
    </Part>
    <Show k="win" note="The state rules, checked on December 12, 2026. For shoppers, not legal advice."><Window host="wellinhaled.com/states" src="/shots/well-inhaled-state-rules.webp" alt="A map of the United States made of tiles, one per state, colored by its rules" /></Show>
    <Part h="What was hard">
      <Points list={[
        ['The same thing under many names.', 'Stores name one product in many ways. The matcher compares brand, model, flavor, strength, size and pack, and any doubt goes to a person. 8,482 of 9,092 store listings were matched.'],
        ['Reading stores politely.', 'The price reader says who it is, obeys each site\'s rules, waits at least ten seconds between requests and stops when a site says no.'],
        ['Not trusting a zero.', 'Some products sold as nicotine-free aren\'t, according to lab tests. So the site keeps track of who makes each claim.'],
        ['Ten languages, no slower.', 'Every page is prepared in each language ahead of time.'],
      ]} />
    </Part>
    <Part h="What it does today">
      <p>The site has been public since December 15, 2026. The numbers above are from that day, and they change as products and prices are checked again.</p>
      <p>Do you have a lot of products, places or prices that people should be able to search and compare? This is the kind of site that does it, and here is <a href="/prices">what a website costs</a>. Search and compare are built on top of it, at a price you hear before we start.</p>
    </Part>
    <Part h="Built with"><p>Next.js and Postgres, with pages prepared ahead of time so they open fast. Tailwind CSS for the light and the dark look. More than 5,700 automated tests check the rules, and walk through the site the way a visitor would.</p></Part>
  </>,
  end: 'What should people be able to compare?', next: ['/prices', '/work/what-helped', '/work/spysocial'],
};
