import { APP_ROUTES } from "@/constants/app-routes"

export const siteConfig = {
  name: "BuyWise",
  description:
    "Evidence-backed product research, price intelligence, review analysis, and personalized trade-off synthesis.",
  links: {
    twitter: "https://twitter.com",
    github: "https://github.com",
  },
  navItems: [
    {
      href: APP_ROUTES.HOME,
      label: "Home",
    },
    {
      href: APP_ROUTES.SEARCH,
      label: "Search",
    },
    {
      href: APP_ROUTES.RESEARCH,
      label: "Research",
    },
    {
      href: APP_ROUTES.COMPARE,
      label: "Compare",
    },
  ],
}

export const META_THEME_COLORS = {
  light: "#ffffff",
  dark: "#09090b",
}
