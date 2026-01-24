import { z } from "zod";

export const schemaOtherCoreTypes = z.object({
    bytesProperty: z.base64(),
    stringProperty: z.string().default("default value"),
    booleanProperty: z.boolean().default(true),
    nullProperty: z.null(),
    ArrayProperty: z.array(z.number()).default([
        0,
        1,
        2
    ]),
    unknownProperty: z.unknown()
});