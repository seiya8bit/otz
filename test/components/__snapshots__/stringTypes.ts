import { z } from "zod";

export const schemaStringTypes = z.object({
    standardProperty: z.string().default("default value"),
    patternProperty: z.string().regex(new RegExp("^[a-z]+$")).default("abc"),
    urlProperty: z.url().default("https://example.com")
});