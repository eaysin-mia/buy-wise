/* global process */
import { MongoClient } from "mongodb"
import { loadEnvUri } from "./lib/load-env-uri.mjs"

const email = process.argv[2]?.trim().toLowerCase()

if (!email || !email.includes("@")) {
  console.error("Usage: pnpm --filter web auth:make-admin <email>")
  process.exit(1)
}

const uri = loadEnvUri()
const client = new MongoClient(uri)

try {
  await client.connect()
  const users = client.db().collection("user")
  const user = await users.findOne({ email })

  if (!user) {
    console.error(`No user found with email: ${email}`)
    console.error("Sign up first at /auth/sign-up, then run this script again.")
    process.exit(1)
  }

  if (user.role === "admin") {
    console.log(`User ${email} already has role "admin".`)
    process.exit(0)
  }

  await users.updateOne({ _id: user._id }, { $set: { role: "admin" } })
  console.log(`Promoted ${email} to "admin".`)
  console.log(
    "If you are already signed in, sign out and back in to refresh your session."
  )
} finally {
  await client.close()
}
