import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import tsconfigPaths from "vite-tsconfig-paths"
import {
  defineConfig,
  mergeConfig,
  type ViteUserConfig,
} from "vitest/config"

const serverOnlyStub = fileURLToPath(
  new URL("./stubs/server-only.ts", import.meta.url)
)
const setupFile = fileURLToPath(new URL("./setup.ts", import.meta.url))

export const nextConfig = defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    alias: {
      "server-only": serverOnlyStub,
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: [setupFile],
    clearMocks: true,
    passWithNoTests: true,
    include: ["**/*.{test,spec}.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/.next/**", "**/dist/**", "**/e2e/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
    },
  },
})

export function createNextConfig(overrides: ViteUserConfig = {}) {
  return mergeConfig(nextConfig, defineConfig(overrides))
}
