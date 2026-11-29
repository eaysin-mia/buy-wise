import { Geist as FontSans, Geist_Mono as FontMono } from "next/font/google"

export const fontSans = FontSans({
  subsets: ["latin"],
  variable: "--font-sans",
})

export const fontHeading = FontSans({
  subsets: ["latin"],
  variable: "--font-heading",
})

export const fontMono = FontMono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const fontVariables = `${fontSans.variable} ${fontHeading.variable} ${fontMono.variable}`
