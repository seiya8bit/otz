# TypeSpec Usage Guide

This guide explains how otz maps TypeSpec definitions to Zod v4.

See [Built-in types | TypeSpec](https://typespec.io/docs/language-basics/built-in-types/).

## Numeric types

| TypeSpec Type | Zod output  |
| ------------- | ----------- |
| numeric       | z.number()  |
| integer       | z.int()     |
| float         | z.number()  |
| int64         | z.int64()   |
| int32         | z.int32()   |
| int16         | z.int()     |
| int8          | z.int()     |
| safeint       | z.int64()   |
| uint64        | z.uint64()  |
| uint32        | z.uint32()  |
| uint16        | z.int()     |
| uint8         | z.int()     |
| float32       | z.float32() |
| float64       | z.float64() |
| decimal       | z.number()  |
| decimal128    | z.number()  |

Example TypeSpec:

```tsp
model NumericTypes {
  numericProperty: numeric;
  integerProperty: integer;
  floatProperty: float;
  int64Property: int64;
  int32Property: int32;
  int16Property: int16;
  int8Property: int8;
  safeintProperty: safeint;
  uint64Property: uint64;
  uint32Property: uint32;
  uint16Property: uint16;
  uint8Property: uint8;
  float32Property: float32;
  float64Property: float64;
  decimalProperty: decimal;
  decimal128Property: decimal128;
}
```

Generated Zod schema:

```ts
export const schemaNumericTypes = z.object({
  numericProperty: z.number(),
  integerProperty: z.int(),
  floatProperty: z.number(),
  int64Property: z.int64(),
  int32Property: z.int32(),
  int16Property: z.int(),
  int8Property: z.int(),
  safeintProperty: z.int64(),
  uint64Property: z.uint64(),
  uint32Property: z.uint32(),
  uint16Property: z.int(),
  uint8Property: z.int(),
  float32Property: z.float32(),
  float64Property: z.float64(),
  decimalProperty: z.number(),
  decimal128Property: z.number(),
});
```

## Date and time types

| TypeSpec Type  | Zod output       |
| -------------- | ---------------- |
| plainDate      | z.iso.date()     |
| plainTime      | z.iso.time()     |
| utcDateTime    | z.iso.datetime() |
| offsetDateTime | z.iso.datetime() |
| duration       | z.iso.duration() |

Example TypeSpec:

```tsp
model DateAndTimeTypes {
  plainDateProperty: plainDate;
  plainTimeProperty: plainTime;
  utcDateTimeProperty: utcDateTime;
  offsetDateTimeProperty: offsetDateTime;
  durationProperty: duration;
}
```

Generated Zod schema:

```ts
export const schemaDateAndTimeTypes = z.object({
  plainDateProperty: z.iso.date(),
  plainTimeProperty: z.iso.time(),
  utcDateTimeProperty: z.iso.datetime(),
  offsetDateTimeProperty: z.iso.datetime(),
  durationProperty: z.iso.duration(),
});
```

## Other core types

| TypeSpec Type   | Zod output            |
| --------------- | --------------------- |
| bytes           | z.base64()            |
| string          | z.string()            |
| boolean         | z.boolean()           |
| null            | z.null()              |
| Array<Element>  | z.array(z.Element())  |
| Record<Element> | z.record(z.Element()) |
| unknown         | z.unknown()           |
| void            | Not supported         |
| never           | Not supported         |

Example TypeSpec:

```tsp
model OtherCoreTypes {
  bytesProperty: bytes;
  stringProperty: string;
  booleanProperty: boolean;
  nullProperty: null;
  ArrayProperty: numeric[];
  recordProperty: Record<numeric>;
  unknownProperty: unknown;
  // voidProperty: void; Not supported
  // neverProperty: never; Not supported
}
```

Generated Zod schema:

```ts
export const schemaOtherCoreTypes = z.object({
  bytesProperty: z.base64(),
  stringProperty: z.string(),
  booleanProperty: z.boolean(),
  nullProperty: z.null(),
  ArrayProperty: z.array(z.number()),
  recordProperty: z.record(z.number()),
  unknownProperty: z.unknown(),
});
```

## String types

| TypeSpec Type | Zod output |
| ------------- | ---------- |
| url           | z.url()    |

Example TypeSpec:

```tsp
model StringTypes {
  urlProperty: url;
}
```

Generated Zod schema:

```ts
export const schemaStringTypes = z.object({
  urlProperty: z.url(),
});
```

## Supported TypeSpec decorators

| TypeSpec Decorator  | Zod output |
| ------------------- | ---------- |
| @minItems()         | .min()     |
| @maxItems()         | .max()     |
| @minLength()        | .min()     |
| @maxLength()        | .max()     |
| @minValue()         | .gte()     |
| @maxValue()         | .lte()     |
| @exclusiveMinimum() | .gt()      |
| @exclusiveMaximum() | .lt()      |

Example TypeSpec:

```tsp
model TypeSpecDecorators {
  @minItems(1)
  @maxItems(5)
  items: string[];

  @minLength(1)
  @maxLength(5)
  name: string;

  @minValue(1)
  @maxValue(5)
  age: int16;

  @minValueExclusive(1)
  @maxValueExclusive(5)
  count: int16;
}
```

Generated Zod schema:

```ts
export const schemaTypeSpecDecorators = z.object({
  items: z.array(z.string()).min(1).max(5),
  name: z.string().min(1).max(5),
  age: z.int().gte(1).lte(5),
  count: z.int().gt(1).lt(5),
});
```

## Supported TypeSpec format decorators

| TypeSpec Format      | Zod output       |
| -------------------- | ---------------- |
| @format("date-time") | z.iso.datetime() |
| @format("date")      | z.iso.date()     |
| @format("time")      | z.iso.time()     |
| @format("duration")  | z.iso.duration() |
| @format("email")     | z.email()        |
| @format("uuid")      | z.uuid()         |
| @format("cuid")      | z.cuid()         |
| @format("cuid2")     | z.cuid2()        |
| @format("uri")       | z.url()          |
| @format("url")       | z.url()          |

## Extended syntax for doc decorator

By using the `zod:` identifier within a doc comment, you can instruct otz to generate Zod schemas with specific requirements.

Example TypeSpec:

```tsp
model ExtendedSyntaxForDocDecorator {
  @doc("Username zod: z.string().min(2, { message: 'Must be 2 or more characters long' })")
  name: string;
}
```

Generated Zod schema:

```ts
export const schemaExtendedSyntaxForDocDecorator = z.object({
  // Username
  name: z.string().min(2, { message: "Must be 2 or more characters long" }),
});
```

## Limitations

- `pattern` is not supported yet for TypeSpec decorators.
