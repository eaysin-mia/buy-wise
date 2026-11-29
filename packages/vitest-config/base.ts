import tsconfigPaths from "vite-tsconfig-paths"
import {
  defineConfig,
  mergeConfig,
  type ViteUserConfig,
} from "vitest/config"

export const baseConfig = defineConfig({
  plugins: [tsconfigPaths()],
  test: {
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

export function createBaseConfig(overrides: ViteUserConfig = {}) {
  return mergeConfig(baseConfig, defineConfig(overrides))
}
