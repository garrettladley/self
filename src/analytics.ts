export const ANALYTICS_EVENTS = {
  blogPostRead: "blog_post_read",
  blogInteractiveUsed: "blog_interactive_used",
  blogPostViewed: "blog_post_viewed",
  experienceLinkClicked: "experience_link_clicked",
  externalLinkClicked: "external_link_clicked",
  projectLinkClicked: "project_link_clicked",
  rssFeedClicked: "rss_feed_clicked",
} as const;

type BlogVisit = {
  slug: string;
  title: string;
  tags: string[];
  blog_visit_id: string;
};

type AnalyticsEventProperties = {
  [ANALYTICS_EVENTS.blogPostViewed]: BlogVisit & { interactives: string[] };
  [ANALYTICS_EVENTS.blogPostRead]: BlogVisit;
  [ANALYTICS_EVENTS.blogInteractiveUsed]: BlogVisit & { interactive: string };
  [ANALYTICS_EVENTS.experienceLinkClicked]: {
    label: string;
    href: string;
  };
  [ANALYTICS_EVENTS.externalLinkClicked]: Partial<BlogVisit> & {
    label: string;
    href: string;
  };
  [ANALYTICS_EVENTS.projectLinkClicked]: {
    project_name: string;
    href: string;
  };
  [ANALYTICS_EVENTS.rssFeedClicked]: undefined;
};

type AnalyticsEvent = keyof AnalyticsEventProperties;
type ClickEvent = Extract<AnalyticsEvent, `${string}_clicked`>;

declare global {
  interface Window {
    __analytics_initialized?: boolean;
    __posthog_initialized?: boolean;
    posthog?: {
      capture(event: string, properties?: Record<string, unknown>): void;
    };
  }
}

function capture<Event extends AnalyticsEvent>(
  event: Event,
  ...properties: AnalyticsEventProperties[Event] extends undefined
    ? []
    : [AnalyticsEventProperties[Event]]
) {
  window.posthog?.capture(event, properties[0] as Record<string, unknown> | undefined);
}

function isClickEvent(event: string): event is ClickEvent {
  return (
    event === ANALYTICS_EVENTS.experienceLinkClicked ||
    event === ANALYTICS_EVENTS.externalLinkClicked ||
    event === ANALYTICS_EVENTS.projectLinkClicked ||
    event === ANALYTICS_EVENTS.rssFeedClicked
  );
}

function linkProperties(link: HTMLAnchorElement) {
  return {
    label: link.textContent?.trim() ?? "",
    href: link.getAttribute("href") ?? "",
  };
}

function captureTrackedClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) return;

  const link = event.target.closest<HTMLAnchorElement>("a[data-analytics-event]");
  if (!link) return;

  const eventName = link.dataset.analyticsEvent;
  if (!eventName || !isClickEvent(eventName)) return;

  if (eventName === ANALYTICS_EVENTS.rssFeedClicked) {
    capture(eventName);
    return;
  }

  const properties = linkProperties(link);
  if (eventName === ANALYTICS_EVENTS.projectLinkClicked) {
    capture(eventName, {
      project_name: link.dataset.analyticsProjectName ?? properties.label,
      href: properties.href,
    });
    return;
  }

  capture(eventName, properties);
}

function parseTags(value: string | undefined): string[] {
  if (!value) return [];

  try {
    const tags: unknown = JSON.parse(value);
    return Array.isArray(tags) && tags.every((tag) => typeof tag === "string") ? tags : [];
  } catch {
    return [];
  }
}

// Count foreground time, pausing after 15 seconds without reader activity.
function trackReading(article: HTMLElement, visit: BlogVisit, signal: AbortSignal) {
  const reading = new AbortController();
  const options = { signal: reading.signal, passive: true };
  let elapsed = 0;
  let last = performance.now();
  const idleTimeout = 15_000;
  let activeUntil = last + idleTimeout;
  let reachedDepth = false;

  function sample() {
    const now = performance.now();
    if (!document.hidden && document.hasFocus()) {
      elapsed += Math.max(0, Math.min(now, activeUntil) - last);
      const box = article.getBoundingClientRect();
      if (box.height && box.top + box.height * 0.75 <= window.innerHeight) reachedDepth = true;
      if (reachedDepth && elapsed >= 30_000) {
        stop();
        capture(ANALYTICS_EVENTS.blogPostRead, visit);
      }
    }
    last = now;
  }

  function resume() {
    sample();
    activeUntil = document.hidden || !document.hasFocus() ? last : last + idleTimeout;
  }

  function stop() {
    clearInterval(timer);
    reading.abort();
  }

  const timer = window.setInterval(sample, 1000);
  signal.addEventListener("abort", stop, { once: true });
  for (const event of ["scroll", "keydown", "pointerdown", "focus"]) {
    window.addEventListener(event, resume, options);
  }
  window.addEventListener("blur", resume, options);
  document.addEventListener("visibilitychange", resume, options);
  sample();
}

function trackBlogVisit() {
  const marker = document.querySelector<HTMLElement>(
    `[data-analytics-page-view="${ANALYTICS_EVENTS.blogPostViewed}"]`,
  );
  const article = marker?.querySelector("article");
  if (!marker || !article) return;

  const visit: BlogVisit = {
    blog_visit_id: crypto.randomUUID(),
    slug: marker.dataset.analyticsSlug ?? "",
    title: marker.dataset.analyticsTitle ?? "",
    tags: parseTags(marker.dataset.analyticsTags),
  };
  const controller = new AbortController();
  const { signal } = controller;
  document.addEventListener("astro:before-swap", () => controller.abort(), { once: true });

  const figures = article.querySelectorAll<HTMLElement>("[data-analytics-interactive]");
  const interactives = new Set<string>();
  for (const figure of figures) {
    const interactive = figure.dataset.analyticsInteractive;
    if (!interactive) continue;
    interactives.add(interactive);
    // Hover and tab focus alone also trigger scrub previews.
    const used = () => {
      if (!interactives.delete(interactive)) return;
      capture(ANALYTICS_EVENTS.blogInteractiveUsed, { ...visit, interactive });
    };
    figure.addEventListener("input", used, { signal });
    figure.addEventListener(
      "pointerdown",
      (event) => {
        if (
          event.button === 0 &&
          event.target instanceof Element &&
          event.target.closest("[data-track]")
        ) {
          used();
        }
      },
      { signal },
    );
  }

  capture(ANALYTICS_EVENTS.blogPostViewed, { ...visit, interactives: [...interactives] });
  trackReading(article, visit, signal);

  function outbound(event: MouseEvent) {
    if (event.type === "auxclick" && event.button !== 1) return;
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>("a[href]");
    if (!link || link.dataset.analyticsEvent || link.origin === location.origin) return;
    if (link.protocol !== "https:" && link.protocol !== "http:") return;
    capture(ANALYTICS_EVENTS.externalLinkClicked, { ...visit, ...linkProperties(link) });
  }
  article.addEventListener("click", outbound, { signal });
  article.addEventListener("auxclick", outbound, { signal });
}

export function initializeAnalytics() {
  if (window.__analytics_initialized) return;

  window.__analytics_initialized = true;
  document.addEventListener("click", captureTrackedClick);
  document.addEventListener("astro:page-load", trackBlogVisit);
}

/** Tags a link to another site, so its owner can see the visit came from here. */
export function withOutboundTracking(href: string, placement: string, site: URL): string {
  const url = new URL(href, site);

  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.origin === site.origin) {
    return href;
  }

  url.searchParams.set("utm_source", site.hostname);
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", "self-site");
  url.searchParams.set("utm_content", placement);

  return url.toString();
}
