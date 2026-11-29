import { getDb } from "@/infra/db/mongo-client"

export async function GET() {
  try {
    await getDb().command({ ping: 1 })
    return Response.json({
      status: "ok",
      db: "connected",
      timestamp: new Date().toISOString(),
    })
  } catch {
    return Response.json(
      {
        status: "degraded",
        db: "disconnected",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    )
  }
}
