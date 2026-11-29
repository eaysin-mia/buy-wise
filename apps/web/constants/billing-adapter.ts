import {
  type BillingAdapter,
  type BillingPlan,
  type BillingScope,
  type BillingState,
  type BillingSubscription,
  // Note: For real providers, import:
  // createStripeBillingAdapter,
  // createPolarBillingAdapter,
} from "@better-auth-ui/core/plugins/billing"

/**
 * Standard pricing plans in Better Auth UI format.
 * Price amounts use the currency's smallest unit (e.g. 2000 USD = $20.00).
 */
export const plans: BillingPlan[] = [
  {
    id: "free",
    name: "Free",
    description: "Ideal for individuals and hobby projects getting started.",
    prices: [
      { id: "free-month", amount: 0, currency: "USD", interval: "month" },
      { id: "free-year", amount: 0, currency: "USD", interval: "year" },
    ],
    features: [
      "Up to 3 members",
      "Community support",
      "1,000 API requests / mo",
      "Basic analytics",
    ],
    highlighted: false,
    seatBased: false,
  },
  {
    id: "pro",
    name: "Pro",
    description: "For fast-moving teams shipping production applications.",
    prices: [
      { id: "pro-month", amount: 2000, currency: "USD", interval: "month" },
      { id: "pro-year", amount: 19200, currency: "USD", interval: "year" },
    ],
    features: [
      "Unlimited members",
      "Priority 24/7 support",
      "50,000 API requests / mo",
      "Custom domains",
      "Advanced audit logs",
    ],
    highlighted: true,
    seatBased: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "Dedicated infrastructure, SLA, and enterprise compliance.",
    prices: [
      {
        id: "enterprise-month",
        amount: 9900,
        currency: "USD",
        interval: "month",
      },
      {
        id: "enterprise-year",
        amount: 95000,
        currency: "USD",
        interval: "year",
      },
    ],
    features: [
      "Dedicated account manager",
      "99.99% uptime SLA",
      "Unlimited API requests",
      "SAML / SSO enforcement",
      "Custom contract & invoicing",
    ],
    highlighted: false,
    seatBased: true,
  },
]

// In-memory state store for showcase mode
const mockStore = new Map<
  string,
  {
    subscription?: BillingSubscription
    seats: number
  }
>()

function getStoreKey(scope: BillingScope): string {
  return scope.type === "user"
    ? `user:${scope.userId}`
    : `org:${scope.organizationId}`
}

/**
 * Showcase billing adapter with interactive simulated lifecycle (checkout, portal, seats, cancellation).
 *
 * TO CONVERT TO A REAL PROVIDER:
 *
 * 1. For Stripe:
 * ```ts
 * import { authClient } from "@/lib/auth-client"
 * import { createStripeBillingAdapter } from "@better-auth-ui/core/plugins/billing"
 *
 * export const billingAdapter = createStripeBillingAdapter(authClient, {
 *   plans,
 *   successUrl: "/settings/billing?checkout=success",
 *   cancelUrl: "/settings/billing?checkout=canceled",
 *   returnUrl: "/settings/billing",
 * })
 * ```
 *
 * 2. For Polar:
 * ```ts
 * import { authClient } from "@/lib/auth-client"
 * import { createPolarBillingAdapter } from "@better-auth-ui/core/plugins/billing"
 *
 * export const billingAdapter = createPolarBillingAdapter(authClient, {
 *   plans,
 *   products: {
 *     pro: { type: "product", value: process.env.NEXT_PUBLIC_POLAR_PRO_PRODUCT_ID! },
 *     enterprise: { type: "product", value: process.env.NEXT_PUBLIC_POLAR_ENTERPRISE_PRODUCT_ID! },
 *   },
 *   successUrl: "/settings/billing?checkout=success",
 *   cancelUrl: "/settings/billing?checkout=canceled",
 *   returnUrl: "/settings/billing",
 * })
 * ```
 */
export const billingAdapter: BillingAdapter = {
  id: "showcase",
  scopes: { user: true, organization: true },
  supports: { cancel: true, restore: true, seats: true },

  async listPlans() {
    return plans
  },

  async getState(scope: BillingScope): Promise<BillingState> {
    const key = getStoreKey(scope)
    const stored = mockStore.get(key)

    const sub: BillingSubscription = stored?.subscription ?? {
      id: `sub_${key}`,
      planId: "pro",
      planName: "Pro",
      status: "active",
      interval: "month",
      seats: stored?.seats ?? 3,
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      cancelAtPeriodEnd: false,
    }

    return {
      subscription: sub,
      usage: [
        {
          id: "api_requests",
          label: "Monthly API requests",
          used: 12450,
          limit: 50000,
          unit: "requests",
        },
        {
          id: "storage",
          label: "Team file storage",
          used: 4,
          limit: 20,
          unit: "GB",
        },
      ],
    }
  },

  async checkout(scope, input) {
    const key = getStoreKey(scope)
    const targetPlan =
      plans.find((p) => p.id === input.planId) ?? plans[1] ?? plans[0]!
    const price =
      targetPlan.prices.find((p) => p.id === input.priceId) ??
      targetPlan.prices[0]!

    mockStore.set(key, {
      subscription: {
        id: `sub_${Date.now()}`,
        planId: targetPlan.id,
        planName: targetPlan.name,
        priceId: price.id,
        interval: price.interval,
        status: "active",
        seats: input.seats ?? 1,
        currentPeriodEnd: new Date(
          Date.now() +
            (price.interval === "year" ? 365 : 30) * 24 * 60 * 60 * 1000
        ),
        cancelAtPeriodEnd: false,
      },
      seats: input.seats ?? 1,
    })

    return {}
  },

  async openPortal() {
    return {}
  },

  async cancel(scope) {
    const key = getStoreKey(scope)
    const current = mockStore.get(key)
    if (current?.subscription) {
      current.subscription.cancelAtPeriodEnd = true
      current.subscription.canceledAt = new Date()
    }
    return {}
  },

  async restore(scope) {
    const key = getStoreKey(scope)
    const current = mockStore.get(key)
    if (current?.subscription) {
      current.subscription.cancelAtPeriodEnd = false
      current.subscription.canceledAt = undefined
    }
    return {}
  },

  async updateSeats(scope, _subId, seats) {
    const key = getStoreKey(scope)
    const current = mockStore.get(key)
    if (current) {
      current.seats = seats
      if (current.subscription) {
        current.subscription.seats = seats
      }
    }
    return {}
  },
}
