import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { ActionProposalDto } from "@buywise/dtos/research"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ResearchActionCard } from "@/features/research/components/research-action-card"

afterEach(() => {
  cleanup()
})

const SESSION_ID = "65f1a2b3c4d5e6f7a8b9c010"
const MESSAGE_ID = "65f1a2b3c4d5e6f7a8b9c020"

describe("ResearchActionCard", () => {
  it("renders NEEDS_INPUT questionnaire and cancels cleanly", () => {
    const onCancel = vi.fn()
    const proposal: ActionProposalDto = {
      actionId: "act-1",
      status: "NEEDS_INPUT",
      action: {
        type: "CREATE_PRICE_ALERT",
        productName: "Samsung Galaxy A55",
        alertType: "TARGET_PRICE",
        currency: "BDT",
        country: "BD",
        channels: ["IN_APP"],
        sellerIds: [],
        sellerNames: [],
      },
      missingFields: ["targetPriceMinor"],
      clarifications: [
        {
          key: "target_price",
          question: "What target price (BDT) should trigger the alert?",
          options: [],
        },
      ],
      requiresAccount: true,
      summary: "Create price alert for Samsung Galaxy A55",
    }

    render(
      <ResearchActionCard
        sessionId={SESSION_ID}
        messageId={MESSAGE_ID}
        proposal={proposal}
        onCancel={onCancel}
      />
    )

    expect(
      screen.getByText("What target price (BDT) should trigger the alert?")
    ).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(onCancel).toHaveBeenCalledWith({
      messageId: MESSAGE_ID,
      actionId: "act-1",
    })
  })

  it("renders READY_TO_CONFIRM card with preference notice and submits edited alert values", () => {
    const onConfirm = vi.fn()
    const proposal: ActionProposalDto = {
      actionId: "act-2",
      status: "READY_TO_CONFIRM",
      action: {
        type: "CREATE_PRICE_ALERT",
        productId: "65f1a2b3c4d5e6f7a8b9c030",
        variantId: "65f1a2b3c4d5e6f7a8b9c040",
        productName: "Samsung Galaxy A55",
        productSlug: "samsung-galaxy-a55",
        alertType: "TARGET_PRICE",
        targetPriceMinor: 4000000,
        currency: "BDT",
        country: "BD",
        channels: ["IN_APP", "EMAIL"],
        sellerIds: [],
        sellerNames: [],
      },
      missingFields: [],
      clarifications: [],
      preferencePatch: { notifications: { email: true, inApp: true } },
      requiresAccount: true,
      summary: "Create price alert for Samsung Galaxy A55",
    }

    render(
      <ResearchActionCard
        sessionId={SESSION_ID}
        messageId={MESSAGE_ID}
        proposal={proposal}
        onConfirm={onConfirm}
      />
    )

    expect(
      screen.getByText(/Your account preferences will be saved first/i)
    ).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Confirm & Run" }))
    expect(onConfirm).toHaveBeenCalledWith({
      messageId: MESSAGE_ID,
      actionId: "act-2",
      preferencePatch: { notifications: { email: true, inApp: true } },
      actionOverrides: {
        targetPriceMinor: 4000000,
        channels: ["IN_APP", "EMAIL"],
      },
    })
  })

  it("shows GuestUpgradePrompt for anonymous guests on account-only READY_TO_CONFIRM actions", () => {
    const proposal: ActionProposalDto = {
      actionId: "act-3",
      status: "READY_TO_CONFIRM",
      action: {
        type: "SAVE_PRODUCT",
        productId: "65f1a2b3c4d5e6f7a8b9c030",
        variantId: "65f1a2b3c4d5e6f7a8b9c040",
        productName: "Samsung Galaxy A55",
        country: "BD",
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: true,
      summary: "Save Samsung Galaxy A55 to your watchlist",
    }

    render(
      <ResearchActionCard
        sessionId={SESSION_ID}
        messageId={MESSAGE_ID}
        proposal={proposal}
        isAnonymous
      />
    )

    expect(screen.queryByRole("button", { name: "Confirm & Run" })).toBeNull()
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy()
  })

  it("renders EXECUTED receipt badge with deep link", () => {
    const proposal: ActionProposalDto = {
      actionId: "act-4",
      status: "EXECUTED",
      action: {
        type: "REFRESH_PRODUCT",
        productId: "65f1a2b3c4d5e6f7a8b9c030",
        productName: "Samsung Galaxy A55",
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: false,
      summary: "Queue live price & stock refresh for Samsung Galaxy A55",
      resultUrl: "/p/samsung-galaxy-a55",
      executedAt: "2026-12-06T00:00:00.000Z",
    }

    render(
      <ResearchActionCard
        sessionId={SESSION_ID}
        messageId={MESSAGE_ID}
        proposal={proposal}
      />
    )

    expect(screen.getByText("Completed")).toBeTruthy()
    const link = screen.getByRole("button", { name: /Open/i })
    expect(link.getAttribute("href")).toBe("/p/samsung-galaxy-a55")
  })

  it("renders superseded NEEDS_INPUT and READY_TO_CONFIRM cards as non-interactive", () => {
    const needsInputProposal: ActionProposalDto = {
      actionId: "act-sup-1",
      status: "NEEDS_INPUT",
      action: {
        type: "CREATE_PRICE_ALERT",
        productName: "Nothing Phone (2a)",
        alertType: "TARGET_PRICE",
        currency: "BDT",
        country: "BD",
        channels: ["IN_APP"],
        sellerIds: [],
        sellerNames: [],
      },
      missingFields: ["targetPriceMinor"],
      clarifications: [
        {
          key: "target_price",
          question: "Target price?",
          options: [],
        },
      ],
      requiresAccount: true,
      summary: "Create price alert for Nothing Phone (2a)",
    }

    const { rerender } = render(
      <ResearchActionCard
        sessionId={SESSION_ID}
        messageId={MESSAGE_ID}
        proposal={needsInputProposal}
        isSuperseded
      />
    )

    expect(screen.getByText("Answered")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull()

    rerender(
      <ResearchActionCard
        sessionId={SESSION_ID}
        messageId={MESSAGE_ID}
        proposal={{
          ...needsInputProposal,
          status: "READY_TO_CONFIRM",
          missingFields: [],
          clarifications: [],
        }}
        isSuperseded
      />
    )

    expect(screen.getByText("Superseded")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Confirm & Run" })).toBeNull()
  })
})
