/* global process */
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

export function loadEnvUri() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = resolve(process.cwd(), filename)
    if (!existsSync(filePath)) continue

    for (const line of readFileSync(filePath, "utf8").split("\n")) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const eqIndex = trimmed.indexOf("=")
      if (eqIndex === -1) continue
      const key = trimmed.slice(0, eqIndex).trim()
      const value = trimmed
        .slice(eqIndex + 1)
        .trim()
        .replace(/^["']|["']$/g, "")
      if (key === "MONGODB_URI" && value) {
        return value
      }
    }
  }

  return process.env.MONGODB_URI || "mongodb://localhost:27017/better-auth-demo"
}
