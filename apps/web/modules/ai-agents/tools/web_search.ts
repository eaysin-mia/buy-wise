import "server-only"

import { tool } from "ai"
import { z } from "zod"

interface SearchResult {
  title: string
  url: string
  snippet: string
}

export const webSearchTool = tool({
  description:
    "Search the web for up-to-date information, facts, technical documentation, companies, products, or recent news.",
  inputSchema: z.object({
    query: z.string().describe("The search query to look up"),
  }),
  outputSchema: z.object({
    results: z.array(
      z.object({
        title: z.string(),
        url: z.string(),
        snippet: z.string(),
      })
    ),
  }),
  execute: async ({ query }, { abortSignal }) => {
    const timeoutSignal = AbortSignal.timeout(5000)
    const signal = abortSignal
      ? AbortSignal.any([abortSignal, timeoutSignal])
      : timeoutSignal

    const results: SearchResult[] = []

    // 1. Try DuckDuckGo HTML search for real web results
    try {
      const res = await fetch(
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
        {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            Accept: "text/html,application/xhtml+xml",
            "Accept-Language": "en-US,en;q=0.9",
          },
          signal,
        }
      )

      if (res.ok) {
        const html = await res.text()
        // Extract result blocks
        const snippetRegex =
          /<a class="result__snippet[^"]*"[^>]*href="(?<href>[^"]*)"[^>]*>(?<snippet>[\s\S]*?)<\/a>/gi
        const titleRegex =
          /<a class="result__url"[^>]*href="(?<href>[^"]*)"[^>]*>[\s\S]*?<h2 class="result__title">[\s\S]*?<a[^>]*>(?<title>[\s\S]*?)<\/a>/gi

        const snippets: string[] = []
        let match: RegExpExecArray | null
        while (
          (match = snippetRegex.exec(html)) !== null &&
          snippets.length < 5
        ) {
          const raw = match.groups?.snippet || ""
          const cleaned = raw
            .replace(/<[^>]+>/g, "")
            .replace(/\s+/g, " ")
            .trim()
          if (cleaned) snippets.push(cleaned)
        }

        const titles: { title: string; url: string }[] = []
        const generalLinkRegex =
          /<a class="result__snippet[^"]*"[^>]*href="(?<href>[^"]*)"[^>]*>|<h2 class="result__title">\s*<a[^>]*href="(?<href2>[^"]*)"[^>]*>(?<title>[\s\S]*?)<\/a>/gi

        while (
          (match = generalLinkRegex.exec(html)) !== null &&
          titles.length < 5
        ) {
          if (match.groups?.title) {
            const rawTitle = match.groups.title
              .replace(/<[^>]+>/g, "")
              .replace(/\s+/g, " ")
              .trim()
            let url = match.groups.href2 || ""
            // Decode DuckDuckGo redirect url uddg=
            const uddgMatch = /uddg=([^&]+)/.exec(url)
            if (uddgMatch && uddgMatch[1]) {
              try {
                url = decodeURIComponent(uddgMatch[1])
              } catch {}
            }
            if (rawTitle && url && !url.includes("duckduckgo.com")) {
              titles.push({ title: rawTitle, url })
            }
          }
        }

        for (let i = 0; i < Math.min(titles.length, 5); i++) {
          const t = titles[i]
          if (!t) continue
          results.push({
            title: t.title,
            url: t.url,
            snippet: snippets[i] || t.title,
          })
        }
      }
    } catch {
      // Ignore and fallback
    }

    // 2. If no results, fallback to DuckDuckGo Instant Answer API
    if (results.length === 0) {
      try {
        const res = await fetch(
          `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
          { signal }
        )
        if (res.ok) {
          const data = await res.json()
          if (data.AbstractText) {
            results.push({
              title: String(data.Heading || query),
              url: String(
                data.AbstractURL ||
                  `https://duckduckgo.com/?q=${encodeURIComponent(query)}`
              ),
              snippet: String(data.AbstractText),
            })
          }
          if (Array.isArray(data.RelatedTopics)) {
            for (const topic of data.RelatedTopics.slice(0, 4)) {
              if (topic.Text && topic.FirstURL) {
                results.push({
                  title: String(topic.Text).slice(0, 70),
                  url: String(topic.FirstURL),
                  snippet: String(topic.Text),
                })
              }
            }
          }
        }
      } catch {
        // Fallback complete
      }
    }

    return { results }
  },
})

export function getWebSearch(_modelId: string) {
  return webSearchTool
}
