import { z } from "zod";
const author = z.object({
  given: z.string().optional(),
  family: z.string().optional(),
});
const item = z.object({
  DOI: z.string(),
  URL: z.string().optional(),
  title: z.array(z.string()).default([]),
  author: z.array(author).default([]),
  published: z
    .object({ "date-parts": z.array(z.array(z.number())) })
    .optional(),
  reference: z.array(z.object({ DOI: z.string().optional() })).default([]),
});
const response = z.object({
  message: z.object({
    items: z.array(item).max(100),
    "next-cursor": z.string().optional(),
  }),
});
export const validateCrossref = (body: string) =>
  response.parse(JSON.parse(body));
export type CrossrefResult = ReturnType<typeof validateCrossref>;
