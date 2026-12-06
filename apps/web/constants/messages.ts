export const MESSAGES = {
  common: {
    unverified: "Information not verified",
    notEnoughHistory: "Not enough price history yet",
    loading: "Loading…",
    retry: "Try again",
    cancel: "Cancel",
    save: "Save",
    submit: "Submit",
    skip: "Skip",
    share: "Share",
    unshare: "Revoke share",
    copied: "Copied link",
    addToCompare: "Add to Compare",
    inCompare: "In Compare",
    visitStore: "Visit store",
    refreshData: "Refresh data",
    refreshing: "Refreshing…",
  },
  home: {
    heroTitle: "What are you looking to buy?",
    heroSubtitle:
      "Evidence-backed product intelligence, verified local prices, and honest trade-offs.",
    capabilitiesTitle: "Everything you need before buying",
    entryCards: {
      evidence: {
        title: "Evidence-Backed Reports",
        description:
          "Cited specs, customer & pro reviews, recurring issue clusters, and spec-conflict checks.",
      },
      prices: {
        title: "Price History & Discounts",
        description:
          "Live BDT seller offers, 90-day price trends, open-box savings, and suspicious listing flags.",
      },
      alerts: {
        title: "Price Drop Alerts & Notifications",
        description:
          "Set target-price, % drop, or restock alerts via email and in-app notifications.",
      },
      compare: {
        title: "Side-by-Side Comparison",
        description:
          "Compare up to 3 variants on normalized specs, price deltas, and real trade-offs.",
      },
      preferences: {
        title: "Personalized Fit & Preferences",
        description:
          "Adapts verdicts to your budget, warranty, and brand preferences in English, Bangla, or Banglish.",
      },
      alternatives: {
        title: "Smart Alternatives",
        description:
          "Explore cheaper, comparable, or upgrade options with clear price differences and trade-offs.",
      },
    },
  },
  search: {
    title: "Search Products",
    placeholder: "Search phones, laptops, headphones…",
    filtersTitle: "Filters",
    unsupportedCategoryTitle: "Category not supported yet",
    unsupportedCategoryDescription:
      "We're focusing on Smartphones, Laptops, and Audio for now. More categories coming soon.",
    noResultsTitle: "No matching products",
    noResultsDescription:
      "Try broadening your query or starting an AI research session.",
  },
  product: {
    sections: {
      summary: "Overview",
      pricing: "Current Price & Status",
      sellers: "Where to Buy",
      evidence: "Key Claims & Evidence",
      specs: "Specifications",
      priceHistory: "Price History",
    },
    specConflictPrefix: "Conflicting values:",
    claimedLabel: "Claimed",
    measuredLabel: "Measured",
    affiliateDisclosureDefault:
      "Some store links are affiliate links. Affiliate status never affects product rankings or verdicts.",
  },
  compare: {
    title: "Compare Variants",
    subtitle: "Compare up to 3 product variants side by side.",
    emptyTitle: "No variants selected",
    emptyDescription:
      "Add variants from any product page or pick a slot below to start comparing.",
    maxReached: "You can compare up to 3 variants at a time.",
    differencesOnly: "Highlight differences",
  },
  research: {
    historyTitle: "Research History",
    historyEmptyTitle: "No research sessions yet",
    historyEmptyDescription:
      "Ask a buying question or paste a product name to generate your first report.",
    composerPlaceholder:
      "Ask what to buy, paste a product URL, or type @ to mention / for actions…",
    clarificationTitle: "A quick clarification",
    clarificationSubtitle:
      "Answer or skip to tailor your report without consuming extra turns.",
    staleSchemaBanner:
      "This report was generated with an older format. Regenerate for the latest analysis.",
    staleDataBanner:
      "Some price or evidence snapshots in this report may be outdated.",
    chatEmpty: "Ask a follow-up question about this research.",
    chatPlaceholder: "Ask a follow-up question…",
    rateLimitedTitle: "Rate limit reached",
    rateLimitedDefault:
      "You have reached your research limit. Please try again later.",
    aiCapacityTitle: "AI service temporarily busy",
    aiCapacityDefault:
      "Our AI research service is temporarily at capacity. Please try again in a few moments.",
  },
  priceStatus: {
    AT_HISTORICAL_LOW: "At historical low",
    NEAR_LOW: "Near historical low",
    TYPICAL: "Typical price",
    ABOVE_TYPICAL: "Above typical",
    INSUFFICIENT_DATA: "Not enough history yet",
  },
  claimKind: {
    SOURCE_CLAIM: "Source claim",
    INDEPENDENT_MEASUREMENT: "Measured",
    USER_OPINION: "User opinion",
    COMMUNITY_OPINION: "Community",
    SYSTEM_OBSERVATION: "Observed",
    AI_DERIVED: "AI synthesis",
  },
  verdict: {
    BUY_NOW: "Buy Now",
    WAIT: "Wait",
    DEPENDS: "It Depends",
    CONSIDER_ALTERNATIVES: "Consider Alternatives",
    INSUFFICIENT_DATA: "Insufficient Data",
  },
  freshness: {
    fresh: "Updated recently",
    aging: "May need refresh",
    stale: "Stale data",
  },
} as const
