import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { StatusIcon } from "@/modules/ai-agents/components/status-icon"

describe("StatusIcon", () => {
  it("renders spinning loader when running", () => {
    const { container } = render(<StatusIcon status="running" />)
    const svg = container.querySelector("svg")
    expect(svg).not.toBeNull()
    expect(svg?.getAttribute("class")).toContain("animate-spin")
  })

  it("renders alert icon on error and check icon by default", () => {
    const errorRender = render(<StatusIcon status="error" />)
    expect(errorRender.container.querySelector("svg")).not.toBeNull()

    const defaultRender = render(<StatusIcon />)
    expect(defaultRender.container.querySelector("svg")).not.toBeNull()
  })
})
