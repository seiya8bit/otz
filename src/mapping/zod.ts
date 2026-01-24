import type { SchemaObjectType } from "openapi3-ts/oas31";

export const zodBaseTypes = [
  "string",
  "number",
  "bigint",
  "boolean",
  "date",
  "symbol",
  "undefined",
  "null",
  "void",
  "any",
  "unknown",
  "never",
  "array",
  "enum",
  "literal",
  "object",
  "interface",
  "union",
  "record",
] as const;

export const zodNumberTypes = [
  "int",
  "int32",
  "int64",
  "float32",
  "float64",
  "uint32",
  "uint64",
] as const;

export const zodStringTypes = [
  "email",
  "uuid",
  "uuidv4",
  "uuidv6",
  "uuidv7",
  "uri",
  "url",
  "emoji",
  "base64",
  "base64url",
  "nanoid",
  "cuid",
  "cuid2",
  "ulid",
  "guid",
  "hostname",
  "ipv4",
  "ipv6",
  "cidrv4",
  "cidrv6",
  "iso.date",
  "iso.time",
  "iso.datetime",
  "iso.duration",
] as const;

export type ZodType =
  | (typeof zodBaseTypes)[number]
  | (typeof zodNumberTypes)[number]
  | (typeof zodStringTypes)[number];

const numberFormatMap: { [key: string]: (typeof zodNumberTypes)[number] } = {
  int: "int",
  integer: "int",
  int32: "int32",
  int64: "int64",
  float: "float32",
  float32: "float32",
  double: "float64",
  float64: "float64",
  uint8: "int",
  uint16: "int",
  uint32: "uint32",
  uint64: "uint64",
};

const stringFormatMap: { [key: string]: (typeof zodStringTypes)[number] } = {
  email: "email",
  uuid: "uuid",
  uuidv4: "uuidv4",
  uuidv6: "uuidv6",
  uuidv7: "uuidv7",
  uri: "url",
  url: "url",
  emoji: "emoji",
  base64: "base64",
  base64url: "base64url",
  byte: "base64",
  nanoid: "nanoid",
  cuid: "cuid",
  cuid2: "cuid2",
  ulid: "ulid",
  guid: "guid",
  hostname: "hostname",
  ipv4: "ipv4",
  ipv6: "ipv6",
  cidrv4: "cidrv4",
  cidrv6: "cidrv6",
  date: "iso.date",
  time: "iso.time",
  "date-time": "iso.datetime",
  duration: "iso.duration",
};

export function getNumberType(format: string | undefined, schemaType?: SchemaObjectType) {
  const mapped = format ? numberFormatMap[format] : undefined;
  if (mapped) {
    return mapped;
  }
  if (schemaType === "integer") {
    return "int";
  }
  return "number";
}

export function getStringType(format: string | undefined) {
  if (!format) {
    return "string";
  }
  return stringFormatMap[format] ?? "string";
}

export function isBigIntFormat(format: string | undefined) {
  return format === "int64" || format === "uint64";
}
