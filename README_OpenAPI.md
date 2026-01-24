# OpenAPI Usage Guide

This guide explains how otz maps OpenAPI schemas to Zod v4.

## Supported mappings

### Numbers

**Type + format mapping**

| OpenAPI type | format  | Zod output  |
| ------------ | ------- | ----------- |
| number       | (none)  | z.number()  |
| number       | float   | z.float32() |
| number       | float32 | z.float32() |
| number       | double  | z.float64() |
| number       | float64 | z.float64() |
| integer      | (none)  | z.int()     |
| integer      | int32   | z.int32()   |
| integer      | int64   | z.int64()   |
| integer      | uint32  | z.uint32()  |
| integer      | uint64  | z.uint64()  |
| integer      | int8    | z.int()     |
| integer      | int16   | z.int()     |
| integer      | uint8   | z.int()     |
| integer      | uint16  | z.int()     |

**Constraints**

| Keywords               | Zod output |
| ---------------------- | ---------- |
| minimum: x             | .gte(x)    |
| maximum: x             | .lte(x)    |
| exclusiveMinimum: true | .gt(x)     |
| exclusiveMaximum: true | .lt(x)     |

**Example**

```yaml
components:
  schemas:
    GenericNumber:
      type: number
    FloatNumber:
      type: number
      format: float
    Int32Integer:
      type: integer
      format: int32
    Int64Integer:
      type: integer
      format: int64
      minimum: 2
      maximum: 5
      exclusiveMinimum: true
      exclusiveMaximum: true
```

```ts
export const schemaGenericNumber = z.number();
export const schemaFloatNumber = z.float32();
export const schemaInt32Integer = z.int32();
export const schemaInt64Integer = z.int64().gt(2).lt(5);
```

### Strings

**Format mapping**

| OpenAPI format | Zod output       |
| -------------- | ---------------- |
| date           | z.iso.date()     |
| time           | z.iso.time()     |
| date-time      | z.iso.datetime() |
| duration       | z.iso.duration() |
| email          | z.email()        |
| uuid           | z.uuid()         |
| uuidv4         | z.uuidv4()       |
| uuidv6         | z.uuidv6()       |
| uuidv7         | z.uuidv7()       |
| uri            | z.url()          |
| url            | z.url()          |
| hostname       | z.hostname()     |
| ipv4           | z.ipv4()         |
| ipv6           | z.ipv6()         |
| cidrv4         | z.cidrv4()       |
| cidrv6         | z.cidrv6()       |
| byte           | z.base64()       |
| base64         | z.base64()       |
| base64url      | z.base64url()    |
| nanoid         | z.nanoid()       |
| cuid           | z.cuid()         |
| cuid2          | z.cuid2()        |
| ulid           | z.ulid()         |
| guid           | z.guid()         |
| emoji          | z.emoji()        |

**Constraints**

| Keywords     | Zod output            |
| ------------ | --------------------- |
| minLength: x | .min(x)               |
| maxLength: x | .max(x)               |
| pattern: x   | .regex(new RegExp(x)) |

**Example**

```yaml
components:
  schemas:
    GenericString:
      type: string
      minLength: 2
      maxLength: 5
    DateTimeString:
      type: string
      format: date-time
    EmailString:
      type: string
      format: email
    ByteString:
      type: string
      format: byte
    PatternString:
      type: string
      pattern: "^[a-z]+$"
```

```ts
export const schemaGenericString = z.string().min(2).max(5);
export const schemaDateTimeString = z.iso.datetime();
export const schemaEmailString = z.email();
export const schemaByteString = z.base64();
export const schemaPatternString = z.string().regex(new RegExp("^[a-z]+$"));
```

### Boolean

```yaml
components:
  schemas:
    Boolean:
      type: boolean
```

```ts
export const schemaBoolean = z.boolean();
```

### Array

| Keywords    | Zod output |
| ----------- | ---------- |
| minItems: x | .min(x)    |
| maxItems: x | .max(x)    |

```yaml
components:
  schemas:
    Array:
      type: array
      items:
        type: string
```

```ts
export const schemaArray = z.array(z.string());
```

### Object

```yaml
components:
  schemas:
    Object:
      type: object
      properties:
        id:
          type: integer
        username:
          type: string
        name:
          type: string
      required:
        - id
        - username
```

```ts
export const schemaObject = z.object({
  id: z.int(),
  username: z.string(),
  name: z.string().optional(),
});
```

**additionalProperties**

| additionalProperties | Zod output                           |
| -------------------- | ------------------------------------ |
| true                 | z.record(z.unknown())                |
| false                | z.object({...}).strict()             |
| { schema }           | z.record(schema) / .catchall(schema) |

```yaml
components:
  schemas:
    RecordOnly:
      type: object
      additionalProperties:
        type: string
    ObjectWithExtra:
      type: object
      properties:
        id:
          type: integer
      additionalProperties: true
```

```ts
export const schemaRecordOnly = z.record(z.string());
export const schemaObjectWithExtra = z
  .object({
    id: z.int(),
  })
  .catchall(z.unknown());
```

<details>
<summary>Nested objects</summary>

```yaml
components:
  schemas:
    User:
      type: object
      properties:
        id:
          type: integer
        name:
          type: string
        contact_info:
          type: object
          properties:
            email:
              type: string
              format: email
            phone:
              type: string
```

```ts
export const schemaUser = z.object({
  id: z.int().optional(),
  name: z.string().optional(),
  contact_info: z
    .object({
      email: z.email().optional(),
      phone: z.string().optional(),
    })
    .optional(),
});
```

</details>

## Custom validation using description keyword

You can override the default validation by embedding Zod rules directly into the `description` field of a property. Prefix the rule with `zod:`.

### Example

```yaml
components:
  schemas:
    StringTypes:
      type: object
      required:
        - CustomValidationString
      properties:
        CustomValidationString:
          type: string
          minLength: 4
          description: 'Custom validation zod: z.string().min(1, { message: "Required." })'
```

```ts
export const schemaStringTypes = z.object({
  // Custom validation
  CustomValidationString: z.string().min(1, { message: "Required." }),
});
```

## Limitations

- Validation of `pattern` uses `new RegExp(pattern)`, which may differ from some OpenAPI regex flavors.
