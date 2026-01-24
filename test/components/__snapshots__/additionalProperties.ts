import { z } from "zod";

export const schemaRecordOnly = z.record(z.string());

export const schemaRecordUnknown = z.record(z.unknown());

export const schemaStrictObject = z
  .object({
    id: z.int(),
  })
  .strict();

export const schemaObjectWithExtra = z
  .object({
    id: z.int(),
  })
  .catchall(z.string());
