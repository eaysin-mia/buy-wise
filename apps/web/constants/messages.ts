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
    entryCards: {
      research: {
        title: "Evidence-Backed Reports",
        description:
          "Structured buying verdicts with cited specs, reviews, and trade-offs.",
      },
      compare: {
        title: "Compare Variants",
        description:
          "Put up to 3 variants side by side with clear spec and price differences.",
      },
      alternatives: {
        title: "Search & Alternatives",
        description:
          "Browse verified phones, laptops, and audio or find cheaper upgrades.",
      },
      needs: {
        title: "Match Your Needs",
        description:
          "Describe your budget and priorities in plain language above.",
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
