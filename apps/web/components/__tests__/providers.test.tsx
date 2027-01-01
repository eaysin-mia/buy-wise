import { render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

type AuthProviderProbeProps = {
  children: ReactNode
  emailAndPassword?: {
    enabled?: boolean
  }
  socialProviders?: readonly string[]
}

vi.mock("@workspace/ui/components/auth/auth-provider", () => ({
  AuthProvider: ({
    children,
    emailAndPassword,
    socialProviders,
  }: AuthProviderProbeProps) => (
    <div
      data-testid="auth-provider-config"
      data-email-password-enabled={String(emailAndPassword?.enabled)}
      data-social-providers={socialProviders?.join(",") ?? ""}
    >
      {children}
    </div>
  ),
}))

vi.mock("@workspace/ui/components/auth", () => ({
  useSession: () => ({ data: null }),
}))

vi.mock("@workspace/ui/components/sonner", () => ({
  Toaster: () => null,
}))

vi.mock("@/lib/auth-client", () => ({
  authClient: {},
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}))

vi.mock("next-themes", () => ({
  useTheme: () => ({
    setTheme: vi.fn(),
    theme: "light",
  }),
}))

import { Providers } from "../providers"

describe("Providers auth configuration", () => {
  it("exposes Google while retaining email and password authentication", () => {
    render(
      <Providers>
        <span>Application content</span>
      </Providers>
    )

    const authConfig = screen.getByTestId("auth-provider-config")
    expect(authConfig.getAttribute("data-social-providers")).toBe("google")
    expect(authConfig.getAttribute("data-email-password-enabled")).toBe("true")
    expect(screen.getByText("Application content")).toBeTruthy()
  })
})
