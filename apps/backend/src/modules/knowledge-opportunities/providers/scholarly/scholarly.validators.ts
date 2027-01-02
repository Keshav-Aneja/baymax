import { z } from "zod";
const optionalText = z.string().nullish();
const textList = z.array(z.string()).nullish();
export const openAlexWork = z.object({
  id: z.string(),
  doi: optionalText,
  title: optionalText,
  display_name: optionalText,
  publication_year: z.number().int().nullish(),
  authorships: z
    .array(
      z.object({
        author: z.object({
          id: optionalText,
          display_name: optionalText,
          orcid: optionalText,
        }),
      }),
    )
    .nullish(),
  referenced_works: textList,
  related_works: textList,
  is_retracted: z.boolean().nullish(),
});
export const openAlexSearchResponse = z.object({
  results: openAlexWork.array(),
});
const crossrefRelation = z.object({ id: z.string(), "id-type": z.string() });
export const crossrefWork = z.object({
  message: z.object({
    DOI: z.string(),
    title: textList,
    author: z
      .array(
        z.object({
          given: optionalText,
          family: optionalText,
          name: optionalText,
          ORCID: optionalText,
        }),
      )
      .nullish(),
    published: z
      .object({ "date-parts": z.array(z.array(z.number().int())) })
      .nullish(),
    reference: z.array(z.object({ DOI: optionalText })).nullish(),
    relation: z.record(z.string(), z.array(crossrefRelation)).nullish(),
    "updated-by": z
      .array(
        z.object({ type: z.string(), source: optionalText, DOI: optionalText }),
      )
      .nullish(),
  }),
});
export const citationResponse = z.array(
  z.object({ citing: z.string(), cited: z.string() }),
);
export const unpaywallResponse = z.object({
  doi: z.string(),
  is_oa: z.boolean(),
  oa_locations: z
    .array(
      z.object({
        url_for_pdf: optionalText,
        url_for_landing_page: optionalText,
        license: optionalText,
        version: optionalText,
      }),
    )
    .nullish(),
});
