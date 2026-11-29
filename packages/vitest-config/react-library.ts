import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import tsconfigPaths from "vite-tsconfig-paths"
import {
  defineConfig,
  mergeConfig,
  type ViteUserConfig,
} from "vitest/config"

const setupFile = fileURLToPath(new URL("./setup.ts", import.meta.url))

export const reactLibraryConfig = defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "jsdom",
    setupFiles: [setupFile],
    clearMocks: true,
    passWithNoTests: true,
    include: ["**/*.{test,spec}.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/.next/**", "**/dist/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
    },
  },
})

export function createReactLibraryConfig(overrides: ViteUserConfig = {}) {
  return mergeConfig(reactLibraryConfig, defineConfig(overrides))
}
