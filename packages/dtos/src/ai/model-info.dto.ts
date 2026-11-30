import { z } from "zod"

export const ModelInfoSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
})

export type ModelInfoDto = z.infer<typeof ModelInfoSchema>
