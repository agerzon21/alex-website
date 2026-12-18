import { EMAIL, INSTAGRAM, TEL, TEL_SHOWN, WAY } from '../shared/contact';

/** The way to every other page, in the footer. Well Inhaled only shows among the work, never on pages about prices and services: Google doesn't let ads lead to it. */
export default function Links({ all = true, contact = true }: { all?: boolean; /** Off where the same links stand right below. */ contact?: boolean }) {
  const groups: [string, [string, string][]][] = [
    ['What we build', [['/prices', 'Websites and prices'], ['/booking', 'Booking websites'], ['/photographers', 'Websites for photographers'], ['/apps', 'Apps for iPhone and Android']]],
    ['How it was built', [['/work/spysocial', 'SpySocial'], ['/photographers', 'Vero Photography'], ...(all ? [['/work/well-inhaled', 'Well Inhaled'] as [string, string]] : []), ['/work/what-helped', 'What Helped']]],
    ['Good to know', [['/review', 'Free website review'], ['/yours', 'Who owns your website?'], ['/leave-wix', 'Leaving Wix'], ['/designer-gone', 'When your designer is gone'], ['/prices#pay', 'How paying works'], ['/seo', 'Getting found on Google'], ...(contact ? [['/login', 'Client login'] as [string, string]] : [])]],
    ...(contact ? [['Contact', [['/#start', 'Tell us your idea'], ...(TEL ? [[`tel:${TEL}`, TEL_SHOWN]] : []), [`mailto:${EMAIL}`, EMAIL], ...(INSTAGRAM ? [[`https://www.instagram.com/${INSTAGRAM}/`, 'Instagram']] : []), ...(WAY.linkedin.href ? [[WAY.linkedin.href, 'LinkedIn']] : []), ['https://github.com/agerzon21', 'GitHub']]] as [string, [string, string][]]] : []),
  ];
  return <nav className="links" aria-label="All pages">{groups.map(([h, list]) => <div key={h}><h2>{h}</h2><ul>{list.map(([to, name]) => <li key={name}><a href={to} {...(to.startsWith('https') ? { target: '_blank', rel: 'noopener' } : {})}>{name}</a></li>)}</ul></div>)}</nav>;
}
