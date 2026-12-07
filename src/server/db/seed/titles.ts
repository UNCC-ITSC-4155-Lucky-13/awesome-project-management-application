import { faker } from "@faker-js/faker";

/** Issue titles for Acme Eats, a food ordering app that works in sprints. */
const EATS_TITLES = [
  "Add GitHub sign-in to the onboarding flow",
  "Show today's menu for each location",
  "Cache menus for offline viewing",
  "Add allergen filters to the menu screen",
  "Show nutrition facts on the item detail page",
  "Let customers favorite menu items",
  "Push notification when a favorite item is back",
  "Display live wait times for each location",
  "Add loyalty points card to the home screen",
  "Handle expired sessions without logging the user out",
  "Refresh tokens in the background",
  "Paginate the order history endpoint",
  "Add scheduled pickup orders",
  "Validate pickup times against store hours",
  "Show order status updates in real time",
  "Fix duplicate orders on double tap",
  "Send a receipt email after checkout",
  "Add Apple Pay and Google Pay",
  "Support gift cards as a payment method",
  "Build admin page for editing store hours",
  "Import weekly menus from the vendor CSV",
  "Fix time zone bug in the store hours banner",
  "Add dark mode to the mobile app",
  "Set up crash reporting",
  "Add analytics events for the checkout funnel",
  "Reduce app bundle size",
  "Fix slow startup on older Android devices",
  "Migrate navigation to the new router",
  "Move API base URL into environment config",
  "Add rate limiting to the public API",
  "Add database index for menu lookups by date",
  "Seed staging with realistic menu data",
  "Set up preview deployments for pull requests",
  "Add CI job for end-to-end tests",
  "Fix flaky checkout end-to-end test",
  "Document the local development setup",
  "Write onboarding guide for new engineers",
  "Add ratings and reviews for menu items",
  "Moderate inappropriate reviews",
  "Add map with directions to each location",
  "Add holiday hours schedule",
  "Support multiple regions",
  "Add search across all menus",
  "Highlight vegan and vegetarian options",
  "Export order history as CSV",
  "Add promo code support at checkout",
  "Show sold out badge on unavailable items",
  "Notify staff when an item sells out",
  "Build kitchen display screen for incoming orders",
  "Print order tickets for the kitchen",
  "Localize the app into Spanish",
  "Audit third-party dependencies for vulnerabilities",
  "Encrypt stored payment tokens",
  "Add audit log for admin menu changes",
  "Add role-based access for store staff",
  "Add bulk edit for menu prices",
  "Design new app icon and splash screen",
  "Prepare App Store screenshots",
  "Submit beta build to TestFlight",
  "Run load test before the holiday promotion",
];

const EATS_SCREENS = [
  "menu screen",
  "checkout screen",
  "order history",
  "home screen",
  "location details page",
  "favorites list",
  "settings screen",
  "admin dashboard",
  "kitchen display",
  "sign-in screen",
  "search results",
  "cart drawer",
  "onboarding flow",
  "rewards page",
  "store locator",
  "receipt screen",
];
const EATS_BUGS = [
  "layout shift",
  "crash on rotate",
  "stale data after refresh",
  "wrong time zone",
  "missing loading state",
  "double submit",
  "slow first load",
  "broken deep link",
  "missing screen reader label",
  "scroll position reset",
  "truncated text",
  "wrong currency format",
  "keyboard covering inputs",
  "duplicate requests",
];
const EATS_FEATURES = [
  "filters",
  "sorting",
  "an empty state",
  "loading skeletons",
  "pagination",
  "analytics events",
  "an error boundary",
  "offline support",
  "pull to refresh",
  "a share button",
  "keyboard shortcuts",
  "inline validation",
  "a retry button",
  "saved preferences",
];
const EATS_SERVICES = [
  "orders service",
  "menus API",
  "payments service",
  "notifications worker",
  "auth service",
  "inventory sync job",
  "reporting pipeline",
  "search index",
  "promotions service",
  "delivery tracking service",
];
const EATS_CHORES = [
  "Write integration tests for the",
  "Add monitoring alerts for the",
  "Refactor error handling in the",
  "Improve query performance in the",
  "Add tracing to the",
  "Add load tests for the",
  "Remove dead code from the",
];

/** Issue titles for Acme Marketing Site, run as a kanban board. */
const MARKETING_TITLES = [
  "Redesign the home page hero section",
  "Write copy for the About page",
  "Add leadership bios with photos",
  "Build the events and webinars page",
  "Sync webinars from the events platform",
  "Add registration form to webinar pages",
  "Send webinar confirmation emails",
  "Fix footer links pointing to the old domain",
  "Set up redirects from the old site",
  "Add customer logos section",
  "Create the pricing page",
  "Compress hero and gallery images",
  "Add customer case studies",
  "Add demo request form",
  "Route demo requests to the sales CRM",
  "Add newsletter sign-up",
  "Publish the spring product launch post",
  "Add blog with markdown posts",
  "Add RSS feed for the blog",
  "Generate sitemap.xml",
  "Fix broken links reported by the link checker",
  "Run accessibility audit and fix issues",
  "Add skip to content link",
  "Set up privacy-friendly analytics",
  "Add cookie consent banner",
  "Add contact form with spam protection",
  "Add FAQ page",
  "Add careers page with open roles",
  "Embed product demo video",
  "Set up hosting and custom domain",
  "Add security headers",
  "Automate deploys from the main branch",
  "Add uptime monitoring",
  "Write content style guide",
  "Update brand colors to the new palette",
  "Let marketing edit pages without code changes",
  "Translate the home page into German",
  "A/B test the pricing page headline",
];

const MARKETING_PAGES = [
  "home page",
  "pricing page",
  "blog index",
  "careers page",
  "about page",
  "contact page",
  "webinars page",
  "case studies page",
  "product tour",
  "docs landing page",
  "partners page",
  "press page",
  "security page",
  "integrations page",
  "customer stories page",
  "events page",
  "newsletter archive",
  "support page",
  "status page",
  "brand assets page",
];
const MARKETING_TASKS = [
  "Update copy on the",
  "Refresh screenshots on the",
  "Fix mobile layout on the",
  "Improve SEO metadata on the",
  "Fix low contrast text on the",
  "Speed up load time of the",
  "Add Open Graph image to the",
  "Add analytics events to the",
  "Fix broken links on the",
  "Add a call to action to the",
  "Rewrite the headline on the",
  "Localize the",
];

/**
 * Returns unique titles: the hand-written ones first in random order, then
 * generated ones from realistic parts once those run out.
 */
export function titleSource(pool: readonly string[], generate: () => string) {
  const remaining = faker.helpers.shuffle([...pool]);
  const used = new Set<string>();
  return () => {
    let title = remaining.pop() ?? generate();
    for (let attempt = 1; used.has(title); attempt++)
      title = attempt < 50 ? generate() : `${generate()} (${attempt})`;
    used.add(title);
    return title;
  };
}

const pick = <T>(values: readonly T[]) => faker.helpers.arrayElement(values);

export const eatsTitles = () =>
  titleSource(EATS_TITLES, () =>
    faker.helpers.weightedArrayElement([
      {
        weight: 3,
        value: () => `Fix ${pick(EATS_BUGS)} on the ${pick(EATS_SCREENS)}`,
      },
      {
        weight: 3,
        value: () => `Add ${pick(EATS_FEATURES)} to the ${pick(EATS_SCREENS)}`,
      },
      {
        weight: 2,
        value: () => `${pick(EATS_CHORES)} ${pick(EATS_SERVICES)}`,
      },
    ])(),
  );

export const marketingTitles = () =>
  titleSource(
    MARKETING_TITLES,
    () => `${pick(MARKETING_TASKS)} ${pick(MARKETING_PAGES)}`,
  );
