const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
  "AppleWebKit/537.36 (KHTML, like Gecko) " +
  "Chrome/123.0 Safari/537.36";

const DEFAULT_TIMEOUT_MS = 18000;

const TREND_RADAR = [
  {
    trend: "No special AI markup is required for Google AI features",
    why_it_matters: "Teams can waste time chasing AI-only files or markup instead of fixing crawlability, content quality, structure, and entity clarity.",
    what_to_do: "Invest in crawl health, clear page purpose, structured data already supported by Google, and stronger source-style content instead of AI-only technical hacks.",
    priority: "High"
  },
  {
    trend: "Search engines are exposing AI visibility reporting",
    why_it_matters: "AI surfaces are becoming measurable, which means visibility in AI answers can be managed like a real acquisition channel.",
    what_to_do: "Track AI citations and answer-surface visibility in Bing Webmaster Tools, then map cited pages to click and conversion behavior.",
    priority: "High"
  },
  {
    trend: "Website controls for AI features are getting more granular",
    why_it_matters: "Publishers will need a deliberate stance on what to allow, what to restrict, and how to preserve value capture from content.",
    what_to_do: "Set an explicit AI-crawling and AI-feature policy rather than treating it as an afterthought.",
    priority: "Medium-High"
  },
  {
    trend: "Entity clarity is increasingly important for grounding and answer quality",
    why_it_matters: "AI systems and search engines need clearer signals about what a page is about, what entity it represents, and why it is authoritative.",
    what_to_do: "Strengthen entity pages, organization markup, about pages, authorship, citations, and page-to-entity relationships.",
    priority: "High"
  },
  {
    trend: "Winning back clicks requires pages that do more than expose raw directory-style results",
    why_it_matters: "If directories dominate, the defensive move is not just more directories. It is building click-worthy layers around explanation, comparison, validation, and decision support.",
    what_to_do: "Expand beyond directory inventory into explanatory, task-completion, and answer-oriented pages that give users a reason to click.",
    priority: "High"
  }
];

function timeoutPromise(ms) {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
  });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return Promise.race([fetch(url, options), timeoutPromise(timeoutMs)]);
}

function normalizeInput(urlOrDomain) {
  const raw = String(urlOrDomain || "").trim();
  if (!raw) return "";
  if (!raw.startsWith("http://") && !raw.startsWith("https://")) {
    return `https://${raw}`;
  }
  return raw;
}

function domainFromUrl(url) {
  const parsed = new URL(url);
  let host = parsed.hostname.toLowerCase();
  if (host.startsWith("www.")) host = host.slice(4);
  return host;
}

function cleanText(str) {
  return String(str || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaByName(html, name) {
  const regex1 = new RegExp(
    `<meta[^>]+name=["']${name}["'][^>]+content=["']([\\s\\S]*?)["'][^>]*>`,
    "i"
  );
  const regex2 = new RegExp(
    `<meta[^>]+content=["']([\\s\\S]*?)["'][^>]+name=["']${name}["'][^>]*>`,
    "i"
  );
  return cleanText(html.match(regex1)?.[1] || html.match(regex2)?.[1] || "");
}

function extractAllMatches(html, regex, limit = 10) {
  return [...html.matchAll(regex)]
    .slice(0, limit)
    .map((m) => cleanText(m[1]))
    .filter(Boolean);
}

function uniq(arr) {
  return [...new Set((arr || []).filter(Boolean))];
}

function countMatches(text, terms) {
  const lower = String(text || "").toLowerCase();
  let hits = 0;
  for (const term of terms) {
    const escaped = String(term || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = lower.match(new RegExp(escaped, "g"));
    hits += matches ? matches.length : 0;
  }
  return hits;
}

function classifyBand(score) {
  if (score >= 80) return "High";
  if (score >= 60) return "Medium-High";
  if (score >= 40) return "Medium";
  return "Low-Medium";
}

function round2(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

function titleCase(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function fetchHtml(url) {
  const response = await fetchWithTimeout(url, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch page: HTTP ${response.status}`);
  }

  const html = await response.text();
  const finalUrl = response.url;

  const title = cleanText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
  const meta_description = extractMetaByName(html, "description");
  const h1 = cleanText(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "");
  const h2s = extractAllMatches(html, /<h2[^>]*>([\s\S]*?)<\/h2>/gi, 10);
  const h3s = extractAllMatches(html, /<h3[^>]*>([\s\S]*?)<\/h3>/gi, 10);
  const anchor_texts = extractAllMatches(html, /<a[^>]*>([\s\S]*?)<\/a>/gi, 40);
  const body_text = cleanText(html).slice(0, 50000);

  const links = [];
  const pageUrl = new URL(finalUrl);
  for (const match of html.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)) {
    const href = String(match[1] || "").trim();
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) continue;
    try {
      const abs = new URL(href, finalUrl).toString();
      if (!links.includes(abs)) links.push(abs);
    } catch {
      // ignore malformed
    }
  }

  const internalLinks = links.filter((u) => {
    try {
      return new URL(u).hostname === pageUrl.hostname;
    } catch {
      return false;
    }
  });

  const schemaHints = [];
  if (/"@type"\s*:\s*"Organization"/i.test(html)) schemaHints.push("Organization");
  if (/"@type"\s*:\s*"WebSite"/i.test(html)) schemaHints.push("WebSite");
  if (/"@type"\s*:\s*"BreadcrumbList"/i.test(html)) schemaHints.push("BreadcrumbList");
  if (/"@type"\s*:\s*"FAQPage"/i.test(html)) schemaHints.push("FAQPage");
  if (/"@type"\s*:\s*"Article"/i.test(html)) schemaHints.push("Article");
  if (/"@type"\s*:\s*"Person"/i.test(html)) schemaHints.push("Person");
  if (/"@type"\s*:\s*"SearchAction"/i.test(html)) schemaHints.push("SearchAction");

  return {
    final_url: finalUrl,
    title,
    meta_description,
    h1,
    h2s,
    h3s,
    anchor_texts: uniq(anchor_texts),
    body_text,
    links,
    internal_links: internalLinks,
    schema_hints: schemaHints,
    has_canonical: /<link[^>]+rel=["']canonical["']/i.test(html),
    has_meta_robots: /<meta[^>]+name=["']robots["']/i.test(html),
    has_og: /<meta[^>]+property=["']og:/i.test(html),
    has_twitter: /<meta[^>]+name=["']twitter:/i.test(html),
    has_json_ld: /<script[^>]+type=["']application\/ld\+json["']/i.test(html),
    has_article_words: body_text.split(/\s+/).length >= 400,
    status_code: response.status
  };
}

function buildEvidenceExtracts(scrape) {
  const extracts = [];
  if (scrape.title) extracts.push(`Title: ${scrape.title}`);
  if (scrape.meta_description) extracts.push(`Meta description: ${scrape.meta_description}`);
  if (scrape.h1) extracts.push(`H1: ${scrape.h1}`);
  if (scrape.h2s?.length) extracts.push(`H2s: ${scrape.h2s.slice(0, 6).join(" | ")}`);
  if (scrape.schema_hints?.length) extracts.push(`Schema hints: ${scrape.schema_hints.join(", ")}`);
  extracts.push(`Internal links found: ${scrape.internal_links.length}`);
  return extracts.slice(0, 10);
}

function scoreLandscape(scrape, searchThemes, assumedDirectorySharePct) {
  const text = [
    scrape.title,
    scrape.meta_description,
    scrape.h1,
    ...(scrape.h2s || []),
    ...(scrape.h3s || []),
    ...(scrape.anchor_texts || []),
    scrape.body_text
  ].join(" ").toLowerCase();

  const faqHits = countMatches(text, ["how", "what", "why", "when", "faq", "questions", "guide", "learn"]);
  const trustHits = countMatches(text, ["about", "contact", "help", "support", "privacy", "terms", "company"]);
  const entityHits = countMatches(text, ["organization", "company", "records", "person", "people", "phone", "address"]);
  const contentHits = countMatches(text, ["guide", "article", "blog", "learn", "resources", "faq", "help"]);
  const directoryLikeHits = countMatches(text, ["name search", "people search", "reverse phone", "address lookup", "public records"]);

  const technical_seo_score = Math.min(
    100,
    20 +
    (scrape.has_canonical ? 16 : 0) +
    (scrape.has_meta_robots ? 8 : 0) +
    (scrape.has_json_ld ? 16 : 0) +
    (scrape.has_og ? 6 : 0) +
    (scrape.has_twitter ? 6 : 0) +
    Math.min(20, scrape.internal_links.length / 4)
  );

  const entity_readiness_score = Math.min(
    100,
    20 +
    (scrape.schema_hints.includes("Organization") ? 18 : 0) +
    (scrape.schema_hints.includes("WebSite") ? 10 : 0) +
    (scrape.schema_hints.includes("Person") ? 12 : 0) +
    Math.min(20, entityHits * 2)
  );

  const geo_readiness_score = Math.min(
    100,
    18 +
    (scrape.has_json_ld ? 14 : 0) +
    (scrape.schema_hints.length ? 8 : 0) +
    Math.min(25, contentHits * 3) +
    Math.min(20, faqHits * 2)
  );

  const aeo_readiness_score = Math.min(
    100,
    18 +
    (scrape.schema_hints.includes("FAQPage") ? 20 : 0) +
    (scrape.schema_hints.includes("Article") ? 10 : 0) +
    (scrape.has_article_words ? 14 : 0) +
    Math.min(20, faqHits * 3)
  );

  const content_depth_score = Math.min(
    100,
    15 +
    (scrape.has_article_words ? 20 : 0) +
    Math.min(30, contentHits * 4) +
    Math.min(15, scrape.h2s.length * 2)
  );

  const click_recovery_score = Math.min(
    100,
    25 +
    Math.min(20, contentHits * 3) +
    Math.min(20, faqHits * 3) +
    Math.min(15, trustHits * 2) +
    Math.min(10, (searchThemes || []).length * 2)
  );

  const directory_risk_score = Math.min(
    100,
    30 +
    Math.round(Number(assumedDirectorySharePct || 70) * 0.45) +
    Math.min(20, directoryLikeHits * 2) -
    Math.min(20, contentHits * 2)
  );

  return {
    technical_seo_score,
    entity_readiness_score,
    geo_readiness_score,
    aeo_readiness_score,
    content_depth_score,
    click_recovery_score,
    directory_risk_score
  };
}

function buildScoreExplanations(scores) {
  return {
    technical_seo_score: `Technical SEO scored ${scores.technical_seo_score} based on canonicalization, crawl directives, structured data presence, metadata, and internal linking signals.`,
    entity_readiness_score: `Entity readiness scored ${scores.entity_readiness_score} based on organization/site schema hints and how clearly the page signals what entities it covers.`,
    geo_readiness_score: `GEO readiness scored ${scores.geo_readiness_score} based on structured data, explanatory content, and answerable page language useful for AI-grounded search.`,
    aeo_readiness_score: `AEO readiness scored ${scores.aeo_readiness_score} based on FAQ-like structure, article-style depth, and direct question-answer signals.`,
    content_depth_score: `Content depth scored ${scores.content_depth_score} based on article-like depth and evidence of non-directory content structure.`,
    click_recovery_score: `Click recovery scored ${scores.click_recovery_score} based on how much click-winning explanatory content and trust framing exists beyond raw directory utility.`,
    directory_risk_score: `Directory risk scored ${scores.directory_risk_score} using the assumed dependence on directory traffic and how much the site appears to diversify into richer content types.`
  };
}

function buildTechnicalFindings(scrape) {
  const findings = [];

  findings.push({
    finding: "Canonicalization",
    status: scrape.has_canonical ? "Present" : "Missing / not detected",
    why_it_matters: "Canonical signals remain foundational for consolidation, duplication control, and trusted indexing.",
    recommended_action: scrape.has_canonical
      ? "Audit canonical correctness at scale and confirm Google-selected canonicals align with intended canonicals."
      : "Add and validate canonicals across templates, especially directory-style and faceted page types."
  });

  findings.push({
    finding: "Structured data baseline",
    status: scrape.has_json_ld ? `Present (${scrape.schema_hints.join(", ") || "JSON-LD detected"})` : "Missing / not detected",
    why_it_matters: "Structured data helps search engines understand the page and the entities behind it.",
    recommended_action: scrape.has_json_ld
      ? "Expand from baseline markup into stronger organization, breadcrumb, article, FAQ, and search-action coverage where valid."
      : "Add supported structured data types before spending time on experimental AI-only files."
  });

  findings.push({
    finding: "Internal linking",
    status: `${scrape.internal_links.length} internal links detected`,
    why_it_matters: "Internal links shape crawl paths, page importance, topical clustering, and citation discoverability.",
    recommended_action: scrape.internal_links.length >= 20
      ? "Map internal links to priority page types and ensure click-winning content is not orphaned."
      : "Increase strategic internal linking into guides, FAQ pages, entity pages, and comparison pages."
  });

  findings.push({
    finding: "Metadata / previews",
    status: `${scrape.has_og ? "OG yes" : "OG no"} | ${scrape.has_twitter ? "Twitter yes" : "Twitter no"}`,
    why_it_matters: "Preview metadata supports distribution surfaces and reinforces content packaging discipline.",
    recommended_action: "Ensure title, meta description, OG, and Twitter metadata are aligned to click intent and page purpose."
  });

  return findings;
}

function buildGeoAeoFindings(scrape) {
  const findings = [];

  findings.push({
    area: "AI-search source-worthiness",
    current_signal: scrape.has_article_words ? "Some long-form explanatory content signals detected" : "Little long-form explanatory depth detected",
    gap: "Directory-style utility alone is weaker for AI-answer citation and click recovery.",
    what_to_build: "Create source-style pages that explain methods, use cases, limitations, interpretation, and decision context."
  });

  findings.push({
    area: "Answer-engine formatting",
    current_signal: scrape.schema_hints.includes("FAQPage") ? "FAQ-style answer formatting detected" : "FAQ-style formatting not clearly detected",
    gap: "Answer engines reward pages that are easy to excerpt, quote, summarize, and cite.",
    what_to_build: "Publish concise Q&A modules, question-led headings, short definitions, and expandable answer blocks."
  });

  findings.push({
    area: "Entity clarity",
    current_signal: scrape.schema_hints.length ? `Schema hints detected: ${scrape.schema_hints.join(", ")}` : "Minimal entity/schema signals detected",
    gap: "Search and AI systems need clearer relationships between the brand, the topic, and the page type.",
    what_to_build: "Strengthen organization, person, website, breadcrumb, and page-type semantics across templates."
  });

  findings.push({
    area: "Click-worthy differentiation",
    current_signal: "Homepage signals reviewed",
    gap: "If directories dominate, ranking alone is not enough. Users need a reason to click your result over a directory or AI summary.",
    what_to_build: "Comparison pages, interpretation pages, safety/verification guides, and action-oriented explainers tied to search intent."
  });

  return findings;
}

function buildDirectoryDependence(scores, assumedDirectorySharePct) {
  const riskLevel = classifyBand(scores.directory_risk_score);
  return {
    assumed_directory_share_pct: Number(assumedDirectorySharePct || 70),
    risk_level: riskLevel,
    summary: "If most organic traffic is concentrated in directory-style pages, the business is exposed to both AI-answer disintermediation and click concentration risk.",
    recommendation: "Invest in adjacent page types that convert search impressions into clicks by adding interpretation, trust, explanation, and task-completion value."
  };
}

function buildClickRecoveryModel(payload) {
  const recoverableImpr = Number(payload.recoverable_monthly_impressions || 50000);
  const ctrUplift = Number(payload.benchmark_ctr_uplift_pct || 8);
  const cvr = Number(payload.benchmark_cvr_pct || 2);

  const estimatedIncrementalClicks = Math.round(recoverableImpr * (ctrUplift / 100));
  const estimatedIncrementalSales = Math.round(estimatedIncrementalClicks * (cvr / 100));

  return {
    recoverable_monthly_impressions: recoverableImpr,
    assumed_ctr_uplift_pct: ctrUplift,
    estimated_incremental_clicks: estimatedIncrementalClicks,
    assumed_cvr_pct: cvr,
    estimated_incremental_sales: estimatedIncrementalSales,
    methodology: "This model assumes improved organic packaging and page-type diversification can recover a portion of impressions into incremental clicks, then applies a benchmark organic CVR to estimate incremental sales."
  };
}

function buildInvestmentRecommendations(scores, searchThemes) {
  const themes = (searchThemes || []).slice(0, 6).join(", ") || "core market themes";
  const rows = [];

  rows.push({
    investment_area: "Click-winning non-directory content",
    priority: "High",
    why_now: "Directory concentration increases risk if AI summaries and aggregators answer the query before the click.",
    what_to_fund: "Guides, comparison pages, FAQ-led explainers, interpretation pages, and trust-building pages tied to " + themes + ".",
    expected_upside: "Higher click-through rate, broader query coverage, and better resilience beyond pure directory traffic."
  });

  rows.push({
    investment_area: "Entity and structured-data foundation",
    priority: scores.entity_readiness_score < 60 ? "High" : "Medium-High",
    why_now: "Clearer entity signals help both classic search and AI-grounded systems understand the site.",
    what_to_fund: "Organization, Website, Breadcrumb, Article, FAQ, and page-type markup where valid; stronger About/Help/Methodology pages.",
    expected_upside: "Better eligibility for rich presentation and stronger grounding/citation potential."
  });

  rows.push({
    investment_area: "AEO / answer packaging",
    priority: scores.aeo_readiness_score < 60 ? "High" : "Medium",
    why_now: "Answer engines prefer pages that are easy to excerpt, summarize, and cite.",
    what_to_fund: "Question-led headings, concise answer blocks, summary modules, and template improvements for key content types.",
    expected_upside: "More answer-surface inclusion and more click capture from informational intent."
  });

  rows.push({
    investment_area: "Internal linking and topical architecture",
    priority: scores.technical_seo_score < 65 ? "High" : "Medium",
    why_now: "Better linking helps consolidate authority and expose high-value pages to both crawlers and users.",
    what_to_fund: "Template-level internal linking from directory pages into explanatory and conversion-oriented content.",
    expected_upside: "Improved crawl efficiency, stronger topical clusters, and better support for click-recovery pages."
  });

  return rows;
}

function buildPriorityRoadmap(scores) {
  return [
    {
      phase: "Phase 1",
      workstream: "Technical and entity foundation",
      goal: "Fix canonicals, supported schema, crawl/indexation hygiene, and entity clarity.",
      why_first: "Without a clean base, later content and AI-visibility investments underperform."
    },
    {
      phase: "Phase 2",
      workstream: "Click-recovery content layer",
      goal: "Launch non-directory pages that answer, compare, explain, and validate around high-value intents.",
      why_first: "This is the fastest path to winning back clicks from directories and answer surfaces."
    },
    {
      phase: "Phase 3",
      workstream: "Template packaging for GEO/AEO",
      goal: "Add FAQ modules, summaries, source-style intros, and better heading structures across priority templates.",
      why_first: "Packaging determines whether content gets excerpted, cited, and clicked."
    },
    {
      phase: "Phase 4",
      workstream: "Measurement and iteration",
      goal: "Track AI visibility, answer-surface citations, CTR shifts, and page-type contribution to revenue.",
      why_first: "The organization needs a feedback loop to know which page types and themes deserve more investment."
    }
  ];
}

function buildContentGapMap(searchThemes) {
  const themes = searchThemes && searchThemes.length ? searchThemes : [
    "people search",
    "reverse phone lookup",
    "address lookup",
    "background check"
  ];

  return themes.slice(0, 8).map((theme) => ({
    page_type: `${theme} — click-winning support pages`,
    gap: "Most brands over-focus on raw-result or directory pages and underinvest in pages that interpret, compare, and answer.",
    why_it_matters: "Those support pages are often the ones that can win featured answer-like visibility and drive incremental clicks.",
    build_recommendation: `Create comparison, explanation, FAQ, and interpretation content around "${theme}" with clear next steps into your product flow.`
  }));
}

function buildEntityOpportunities(scrape) {
  const rows = [];

  rows.push({
    entity_area: "Organization + Website",
    opportunity: "Strengthen the brand as a clearly defined source entity.",
    schema_or_signal: "Organization, WebSite, sameAs, contact/support/about signals",
    why_it_matters: "This improves brand clarity for search, knowledge panels, and AI grounding."
  });

  rows.push({
    entity_area: "Page-type semantics",
    opportunity: "Differentiate directory pages, articles, FAQs, and help pages more explicitly.",
    schema_or_signal: "Article, FAQPage, BreadcrumbList, SearchAction where valid",
    why_it_matters: "Clear page purpose helps search engines understand how a page should be used and surfaced."
  });

  rows.push({
    entity_area: "Methodology / source explanation",
    opportunity: "Expose why and how the site works in human-readable and crawlable form.",
    schema_or_signal: "About, methodology, editorial/source pages",
    why_it_matters: "AI systems and users both reward clearer source transparency."
  });

  if (!scrape.schema_hints.includes("Organization")) {
    rows.push({
      entity_area: "Missing Organization markup",
      opportunity: "Add stronger organization-level signals immediately.",
      schema_or_signal: "Organization JSON-LD",
      why_it_matters: "This is basic entity infrastructure and should exist before more advanced experiments."
    });
  }

  return rows.slice(0, 6);
}

function buildAiSearchPlaybook() {
  return [
    {
      play: "Build source-style pages, not just utility pages",
      description: "Pages should explain, define, compare, and interpret — not just expose lookup functionality.",
      why_it_matters: "AI and answer engines need clear, quotable, citable content to use as grounding.",
      next_step: "Prioritize top-intent themes and create source-style companion pages for each."
    },
    {
      play: "Package answers for excerpting",
      description: "Use question-led headings, concise summaries, and structured answer blocks.",
      why_it_matters: "Pages that are easy to excerpt are more likely to appear in answer-driven experiences.",
      next_step: "Refactor top templates with summary modules and FAQ sections."
    },
    {
      play: "Strengthen entity clarity and trust signals",
      description: "Make it obvious who the publisher is, what the page is about, and why it is credible.",
      why_it_matters: "Grounded AI answers lean on authoritative, understandable sources.",
      next_step: "Improve About, Help, Contact, methodology, and schema coverage."
    },
    {
      play: "Measure AI visibility separately from classic SEO",
      description: "AI-answer visibility is not identical to organic rankings and needs its own reporting.",
      why_it_matters: "Without separate measurement, teams cannot see where visibility is shifting.",
      next_step: "Use Bing AI Performance data and pair it with on-site CTR and conversion reporting."
    }
  ];
}

function buildSummary(domain, scores) {
  return `${domain} shows ${classifyBand(scores.directory_risk_score).toLowerCase()} directory dependence risk and ${classifyBand(scores.click_recovery_score).toLowerCase()} click-recovery potential. The highest-return move is likely expanding beyond directory-style pages into answerable, source-style, click-winning content while tightening entity clarity and supported structured data.`;
}

async function analyzeLandscape(inputUrl, env, payload = {}) {
  const market = String(payload.market || "people_search");
  const device = String(payload.device || "mobile");
  const questions = String(payload.questions || "").trim();
  const searchThemes = Array.isArray(payload.search_themes) ? payload.search_themes : [];

  const url = normalizeInput(inputUrl);
  if (!url) throw new Error("Please enter a brand URL or domain.");

  const scrape = await fetchHtml(url);
  const domain = domainFromUrl(scrape.final_url);
  const brandName = titleCase(domain.replace(".com", "").replace(/-/g, " "));

  const scores = scoreLandscape(
    scrape,
    searchThemes,
    Number(payload.assumed_directory_share_pct || 70)
  );

  return {
    brand_name: brandName,
    domain,
    input_url: url,
    market,
    device,
    summary: buildSummary(domain, scores),

    technical_seo_score: scores.technical_seo_score,
    entity_readiness_score: scores.entity_readiness_score,
    geo_readiness_score: scores.geo_readiness_score,
    aeo_readiness_score: scores.aeo_readiness_score,
    content_depth_score: scores.content_depth_score,
    click_recovery_score: scores.click_recovery_score,
    directory_risk_score: scores.directory_risk_score,

    score_explanations: buildScoreExplanations(scores),
    trend_radar: TREND_RADAR,
    technical_findings: buildTechnicalFindings(scrape),
    geo_aeo_findings: buildGeoAeoFindings(scrape),
    directory_dependence: buildDirectoryDependence(
      scores,
      Number(payload.assumed_directory_share_pct || 70)
    ),
    click_recovery_model: buildClickRecoveryModel(payload),
    investment_recommendations: buildInvestmentRecommendations(scores, searchThemes),
    priority_roadmap: buildPriorityRoadmap(scores),
    content_gap_map: buildContentGapMap(searchThemes),
    entity_opportunities: buildEntityOpportunities(scrape),
    ai_search_playbook: buildAiSearchPlaybook(),
    evidence_extracts: buildEvidenceExtracts(scrape),

    crawl_notes: [
      `Fetched ${scrape.final_url} with HTTP ${scrape.status_code}`,
      `Detected ${scrape.internal_links.length} internal links`,
      `Detected schema hints: ${scrape.schema_hints.join(", ") || "none"}`,
      `Canonical present: ${scrape.has_canonical ? "yes" : "no"}`,
      `Meta robots present: ${scrape.has_meta_robots ? "yes" : "no"}`,
      `Context question: ${questions || "none supplied"}`,
      `Search themes supplied: ${searchThemes.join(", ") || "none supplied"}`,
      "This analysis is heuristic and based on the analyzed page plus configured business assumptions."
    ]
  };
}

export async function onRequestPost(context) {
  try {
    const payload = await context.request.json();
    const result = await analyzeLandscape(payload?.url || "", context.env, payload);

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err?.message || String(err) || "Analysis failed" }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" }
      }
    );
  }
}
