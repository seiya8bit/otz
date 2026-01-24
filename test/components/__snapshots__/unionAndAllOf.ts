import { z } from "zod";

export const schemaStringOrNumber = z.union([z.string(), z.number()]);

export const schemaAnyOfExample = z.union([z.string(), z.int(), z.boolean()]);

export const schemaMixedEnumLiterals = z.enum(["active", "inactive", "pending"]);

export const schemaBaseModel = z.object({
    id: z.uuid()
});

export const schemaExtendedModel = schemaBaseModel.merge(z.object({
    name: z.string()
}));

export const schemaTypeArrayUnion = z.union([z.string(), z.null()]);