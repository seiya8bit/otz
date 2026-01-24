import { z } from "zod";

export const schemaUuidVariants = z.object({
    uuidProperty: z.uuid(),
    uuidv4Property: z.uuidv4(),
    uuidv6Property: z.uuidv6(),
    uuidv7Property: z.uuidv7()
});