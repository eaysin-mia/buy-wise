import { APP_ROUTES } from "@/constants/app-routes"

export const siteConfig = {
  name: "BuyWise",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ogImage: "/images/full-light.png",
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
