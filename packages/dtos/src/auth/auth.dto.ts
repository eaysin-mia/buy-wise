import { z } from "zod"

export const AuthUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string(),
  image: z.string().nullable().optional(),
  role: z.string().nullable().optional(),
  isAnonymous: z.boolean().nullable().optional(),
  emailVerified: z.boolean().optional(),
  banned: z.boolean().nullable().optional(),
  banReason: z.string().nullable().optional(),
  banExpires: z.union([z.string(), z.date()]).nullable().optional(),
})

export type AuthUserDto = z.infer<typeof AuthUserSchema>

export const AuthSessionSchema = z.object({
  user: AuthUserSchema,
  session: z.object({
    id: z.string().min(1),
    userId: z.string().min(1),
    expiresAt: z.union([z.string(), z.date()]),
  }),
})

export type AuthSessionDto = z.infer<typeof AuthSessionSchema>
