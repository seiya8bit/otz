import { z } from "zod";

export const schemaZodV4StringFormats = z.object({
    emailProperty: z.email(),
    uuidProperty: z.uuid(),
    emojiProperty: z.emoji(),
    base64urlProperty: z.base64url(),
    nanoidProperty: z.nanoid(),
    cuidProperty: z.cuid(),
    cuid2Property: z.cuid2(),
    ulidProperty: z.ulid(),
    guidProperty: z.guid(),
    hostnameProperty: z.hostname(),
    ipv4Property: z.ipv4(),
    ipv6Property: z.ipv6(),
    cidrv4Property: z.cidrv4(),
    cidrv6Property: z.cidrv6()
});