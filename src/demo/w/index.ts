/** Every demo, by its slug in src/shared/demos.ts. A widget exports its component as default, and `photos = true` when it shows Vero's photos. */
import type { ComponentType } from 'react';
import * as d_website from './website';
import * as d_runs from './runs';
import * as d_brain from './brain';
import * as d_app from './app';
import * as d_inbox from './inbox';
import * as d_drafts from './drafts';
import * as d_helper from './helper';
import * as d_booking from './booking';
import * as d_contracts from './contracts';
import * as d_pay from './pay';
import * as d_classes from './classes';
import * as d_packs from './packs';
import * as d_gifts from './gifts';
import * as d_sms from './sms';
import * as d_calendar from './calendar';
import * as d_shop from './shop';
import * as d_digital from './digital';
import * as d_room from './room';
import * as d_accounts from './accounts';
import * as d_desk from './desk';
import * as d_admin from './admin';
import * as d_live from './live';
import * as d_posts from './posts';
import * as d_ratings from './ratings';
import * as d_rewards from './rewards';
import * as d_stores from './stores';
import * as d_push from './push';
import * as d_offline from './offline';
import * as d_ipad from './ipad';
import * as d_pages from './pages';
import * as d_texts from './texts';
import * as d_language from './language';
import * as d_moved from './moved';
import * as d_import from './import';
import * as d_seo from './seo';
import * as d_tidy from './tidy';
import * as d_map from './map';
import * as d_chart from './chart';
import * as d_visits from './visits';
import * as d_care from './care';
import * as d_newsletter from './newsletter';
import * as d_website_plus from './website-plus';
import * as d_like_big_apps from './like-big-apps';
import * as d_strict_apps from './strict-apps';
import * as d_strict_sites from './strict-sites';
import * as d_marketplace from './marketplace';

export const WIDGETS: Record<string, { default: ComponentType; photos?: boolean }> = {
  'website': d_website,
  'runs': d_runs,
  'brain': d_brain,
  'app': d_app,
  'inbox': d_inbox,
  'drafts': d_drafts,
  'helper': d_helper,
  'booking': d_booking,
  'contracts': d_contracts,
  'pay': d_pay,
  'classes': d_classes,
  'packs': d_packs,
  'gifts': d_gifts,
  'sms': d_sms,
  'calendar': d_calendar,
  'shop': d_shop,
  'digital': d_digital,
  'room': d_room,
  'accounts': d_accounts,
  'desk': d_desk,
  'admin': d_admin,
  'live': d_live,
  'posts': d_posts,
  'ratings': d_ratings,
  'rewards': d_rewards,
  'stores': d_stores,
  'push': d_push,
  'offline': d_offline,
  'ipad': d_ipad,
  'pages': d_pages,
  'texts': d_texts,
  'language': d_language,
  'moved': d_moved,
  'import': d_import,
  'seo': d_seo,
  'tidy': d_tidy,
  'map': d_map,
  'chart': d_chart,
  'visits': d_visits,
  'care': d_care,
  'newsletter': d_newsletter,
  'website-plus': d_website_plus,
  'like-big-apps': d_like_big_apps,
  'strict-apps': d_strict_apps,
  'strict-sites': d_strict_sites,
  'marketplace': d_marketplace,
};
