import { z } from 'zod';

export const TavilySearchResultItemSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  content: z.string(),
  published_date: z.string().optional(),
  score: z.number().optional(),
});

export const TavilySearchResponseSchema = z.object({
  results: z.array(TavilySearchResultItemSchema),
});

export type TavilySearchResponse = z.infer<typeof TavilySearchResponseSchema>;
