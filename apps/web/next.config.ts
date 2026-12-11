import type { NextConfig } from "next"

const localApiUrl =
  process.env.VERCEL === "1"
    ? undefined
    : process.env.API_URL || "http://localhost:3001"

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self' https:",
      "worker-src 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  },
]

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui", "@buywise/dtos"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "img.logo.dev",
      },
    ],
  },
  async rewrites() {
    if (!localApiUrl) {
      return []
    }

    return [
      {
        source: "/v1/out/:path*",
        destination: `${localApiUrl}/v1/out/:path*`,
      },
      {
        source: "/v1/:path*",
        destination: `${localApiUrl}/v1/:path*`,
      },
      {
        source: "/api/:path*",
        destination: `${localApiUrl}/api/:path*`,
      },
    ]
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ]
  },
}

export default nextConfig
