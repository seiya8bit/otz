import { EOL } from "node:os";
import camelCase from "camelcase";
import consola from "consola";
import type {
  ParameterObject,
  ReferenceObject,
  SchemaObject,
  SchemaObjectType,
} from "openapi3-ts/oas31";
import { isReferenceObject, isSchemaObject } from "openapi3-ts/oas31";
import type { CallExpression, Identifier, Node, ObjectLiteralElementLike } from "typescript";
import * as ts from "typescript";
import c from "../constants.js";
import { getGlobalOptions } from "../globals.js";
import helper from "./helper.js";

type NullableSchemaObject = SchemaObject & { nullable: boolean };

const _zodBaseTypes = [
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

/**
 * Defines all the supported number validation types in Zod v4.
 *
 * This constant contains specialized number validation types that can enforce
 * integer constraints, specific bit-widths, and unsigned integer validation.
 * These types provide more precise number validation than the base number type,
 * allowing for validation of integers, 32-bit integers, 64-bit integers,
 * floating point numbers, and unsigned integers.
 *
 * @see https://v4.zod.dev/api#numbers
 */
const _zodNumberTypes = [
  "int",
  "int32",
  "int64",
  "float32",
  "float64",
  "uint32",
  "uint64",
] as const;

/**
 * Defines all the supported string format types in Zod v4.
 *
 * This constant contains all the string validation formats that can be used
 * with Zod's string validation methods. These formats provide specific
 * validation rules for common string patterns like email addresses, UUIDs,
 * IP addresses, and various ISO format strings.
 *
 * @see https://v4.zod.dev/api#string-formats
 */
const _zodStringTypes = [
  "email",
  "uuid",
  "uuidv4",
  "uuidv6",
  "uuidv7",
  "uri",
  "url",
  "emoji", // validates a single emoji character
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
  "cidrv4", // ipv4 CIDR block
  "cidrv6", // ipv6 CIDR block
  "iso.date",
  "iso.time",
  "iso.datetime",
  "iso.duration",
] as const;

/**
 * Represents the supported Zod types, including primitive types and other supported types.
 *
 * @see https://zod.dev/?id=primitives
 */
type ZodType =
  | (typeof _zodBaseTypes)[number]
  | (typeof _zodNumberTypes)[number]
  | (typeof _zodStringTypes)[number];

/**
 * Converts a string into a valid TypeScript identifier.
 *
 * @param str - The string to convert into a valid identifier.
 * @returns A valid TypeScript identifier.
 *
 * @example
 * ```ts
 * toValidIdentifier('123abc') // Returns '_123abc'
 * toValidIdentifier('hello-world') // Returns 'hello_world'
 * toValidIdentifier('class') // Returns '_class' (reserved keyword)
 * toValidIdentifier('') // Returns '_'
 * ```
 *
 * @remarks
 * This function performs the following transformations:
 * - Replaces invalid starting characters with '_'
 * - Converts invalid characters to '_'
 * - Prefixes reserved TypeScript keywords with '_'
 * - Returns '_' for empty strings
 *
 * Valid identifiers must:
 * - Start with a letter, underscore (_), or dollar sign ($)
 * - Contain only letters, numbers, underscores, or dollar signs
 * - Not be a reserved TypeScript keyword
 */
function toValidIdentifier(str: string) {
  if (!str) {
    return "_";
  }
  let result = str.replace(/^[^a-z_$]/i, (match) => (/\d/.test(match) ? `_${match}` : "_"));
  result = result.replace(/[^\w$]/g, "_");

  if (c.TS_RESERVED_KEYWORDS.includes(result)) {
    result = `_${result}`;
  }
  return result;
}

/**
 * Extracts the schema name from a reference string ($ref).
 *
 * @param $ref - The reference string in the format "#/components/schemas/SchemaName".
 * @returns The schema name extracted from the reference path. Returns an empty string if the path is invalid.
 *
 * @example
 * ```ts
 * const ref = "#/components/schemas/User"
 * getSchemaNameFromRef(ref) // Returns "User"
 * ```
 *
 * @remarks
 * This function expects references to follow the OpenAPI convention of using "#/components/schemas/"
 * as the base path. If the reference doesn't follow this convention, a warning will be logged.
 */
function getSchemaNameFromRef($ref: string) {
  if (!$ref.startsWith("#/components/schemas")) {
    consola.warn("$ref does not start with the expected path `#/components/schemas`.");
  }
  return $ref.split("/").pop() ?? "";
}

/**
 * Creates an import declaration for the zod library.
 *
 * @returns A TypeScript import declaration for zod.
 *
 * @example
 * ```ts
 * import { z } from "zod"
 * ```
 */
function createZodImportAst() {
  return ts.factory.createImportDeclaration(
    undefined,
    ts.factory.createImportClause(
      false,
      undefined,
      ts.factory.createNamedImports([
        ts.factory.createImportSpecifier(false, undefined, ts.factory.createIdentifier("z")),
      ]),
    ),
    ts.factory.createStringLiteral("zod"),
    undefined,
  );
}

const numberFormatMap: { [key: string]: (typeof _zodNumberTypes)[number] } = {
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

const stringFormatMap: { [key: string]: (typeof _zodStringTypes)[number] } = {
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

/**
 * Creates a TypeScript property access expression for a specified zod type.
 *
 * @param type - The zod type as a string, which can be 'unknown', 'enum', 'union',
 * 'array', 'object', 'number', or any other valid zod type.
 * @returns A PropertyAccessExpression representing the zod type.
 *
 * @example
 * ```ts
 * createZodPropertyAccessAst('string')
 * // z.string()
 *
 * createZodPropertyAccessAst('array')
 * // z.array()
 * ```
 */
function createZodPropertyAccessAst(type: ZodType) {
  return ts.factory.createPropertyAccessExpression(
    ts.factory.createIdentifier("z"),
    ts.factory.createIdentifier(type),
  );
}

function isBigIntFormat(format: string | undefined) {
  return format === "int64" || format === "uint64";
}

function createLiteralExpression(
  value: unknown,
  options: { forceBigInt?: boolean } = {},
): ts.Expression {
  if (value === null) {
    return ts.factory.createNull();
  }
  if (value === undefined) {
    return ts.factory.createIdentifier("undefined");
  }

  if (Array.isArray(value)) {
    return ts.factory.createArrayLiteralExpression(
      value.map((item) => createLiteralExpression(item, options)),
      true,
    );
  }

  switch (typeof value) {
    case "string": {
      if (options.forceBigInt && helper.isBigIntLiteral(value)) {
        return ts.factory.createBigIntLiteral(value);
      }
      return ts.factory.createStringLiteral(value);
    }
    case "number":
      return options.forceBigInt
        ? ts.factory.createBigIntLiteral(String(Math.trunc(value)))
        : ts.factory.createNumericLiteral(value);
    case "bigint":
      return ts.factory.createBigIntLiteral(String(value));
    case "boolean":
      return value ? ts.factory.createTrue() : ts.factory.createFalse();
    case "object": {
      const properties: ObjectLiteralElementLike[] = Object.keys(
        value as Record<string, unknown>,
      ).map((key) => {
        return ts.factory.createPropertyAssignment(
          ts.factory.createIdentifier(key),
          createLiteralExpression((value as Record<string, unknown>)[key], options),
        );
      });
      return ts.factory.createObjectLiteralExpression(properties, true);
    }
    default:
      return ts.factory.createNull();
  }
}

/**
 * Creates a zod expression based on a given OpenAPI schema object.
 *
 * @param object - The schema object or reference object.
 * @param required - Indicates if the property is required (default is true).
 * @returns A CallExpression or Identifier representing the zod schema.
 *
 * @example
 * ```ts
 * z.string().email().default('user@example.com')
 * z.object({
 *   propA: z.string(),
 *   propB: z.number(),
 * })
 * ```
 */
function createZodSchemaAst(
  object: SchemaObject | ReferenceObject,
  required: boolean = true,
): CallExpression | Identifier {
  if (isReferenceObject(object)) {
    const name = getSchemaNameFromRef(object.$ref);
    return ts.factory.createIdentifier(camelCase(`${c.SCHEMA_PREFIX}_${name}`));
  }

  const createBaseExpression = () => {
    // Enum type
    if (object.enum) {
      const enumValues = object.enum;
      const allStrings = enumValues.every((value) => typeof value === "string");

      if (allStrings) {
        return ts.factory.createCallExpression(createZodPropertyAccessAst("enum"), undefined, [
          ts.factory.createArrayLiteralExpression(
            enumValues.map((e) => ts.factory.createStringLiteral(e as string)),
            false,
          ),
        ]);
      }

      const literals = enumValues.map((value) =>
        ts.factory.createCallExpression(createZodPropertyAccessAst("literal"), undefined, [
          createLiteralExpression(value, { forceBigInt: isBigIntFormat(object.format) }),
        ]),
      );

      if (literals.length === 1) {
        return literals[0];
      }

      return ts.factory.createCallExpression(createZodPropertyAccessAst("union"), undefined, [
        ts.factory.createArrayLiteralExpression(literals, false),
      ]);
    }
    // Union type
    if (object.anyOf || object.oneOf) {
      const target = [...(object?.anyOf ?? []), ...(object?.oneOf ?? [])];
      const unionTypes = target.map((object) => createZodSchemaAst(object));

      return ts.factory.createCallExpression(createZodPropertyAccessAst("union"), undefined, [
        ts.factory.createArrayLiteralExpression(unionTypes, false),
      ]);
    }
    // Handle type as array (union of types)
    if (Array.isArray(object.type)) {
      // Filter out 'null' as it's handled by nullable property
      const types = object.type;
      const unionTypes = types.map((type) => {
        const tempSchema = { ...object };

        // Convert type to string to handle 'null' which is represented as an object
        tempSchema.type = String(type) as SchemaObjectType;

        return createZodSchemaAst(tempSchema);
      });

      return ts.factory.createCallExpression(createZodPropertyAccessAst("union"), undefined, [
        ts.factory.createArrayLiteralExpression(unionTypes, false),
      ]);
    }
    // Null type
    if (hasNullableProperty(object) && !object.type) {
      return ts.factory.createCallExpression(createZodPropertyAccessAst("null"), undefined, []);
    }
    // Extended notation for description
    if (isDocExtendedNotation(object.description)) {
      const schemaExpression = extractZodSchemaFromDescription(object.description);
      return ts.factory.createIdentifier(schemaExpression);
    }

    // Basic types
    switch (object.type) {
      case "array":
        return ts.factory.createCallExpression(createZodPropertyAccessAst("array"), undefined, [
          object.items ? createZodSchemaAst(object.items) : createZodPropertyAccessAst("unknown"),
        ]);
      case "object": {
        const properties = object.properties
          ? Object.entries(object.properties).map(([name, child]) => {
              const required = object.required?.includes(name) ?? false;
              return createZodPropertyAssignmentAst(name, child, required);
            })
          : [];
        return ts.factory.createCallExpression(createZodPropertyAccessAst("object"), undefined, [
          ts.factory.createObjectLiteralExpression(properties, true),
        ]);
      }
      case "integer":
      case "number": {
        const format = object.format ?? "";
        const type = numberFormatMap[format] || (object.type === "integer" ? "int" : "number");

        return ts.factory.createCallExpression(createZodPropertyAccessAst(type), undefined, []);
      }
      case "boolean":
      case "null":
        return ts.factory.createCallExpression(
          createZodPropertyAccessAst(object.type),
          undefined,
          [],
        );
      case "string": {
        const format = object.format ?? "";
        const type = stringFormatMap[format] || "string";

        return ts.factory.createCallExpression(createZodPropertyAccessAst(type), undefined, []);
      }
      default:
        return ts.factory.createCallExpression(
          createZodPropertyAccessAst("unknown"),
          undefined,
          [],
        );
    }
  };

  let expression = createBaseExpression();
  if (ts.isCallExpression(expression)) {
    expression = applyMergeToZodExpression(object, expression);
    expression = applyConstraintsToZodExpression(object, expression);
    expression = applyRequiredToZodExpression(required, expression);
    expression = applyNullableToZodExpression(object, expression);
    expression = applyDefaultToZodExpression(object, expression);
  }

  return expression;
}

/**
 * Generates a zod property assignment for a given property name and schema.
 *
 * @param identifier - The name of the property.
 * @param object - The schema object or reference.
 * @param required - If true, the property is required; otherwise, it's optional.
 * @returns A simplified PropertyAssignment for zod schema generation.
 *
 * @example
 * ```ts
 * a: z.string(),
 * b: z.number()
 * ```
 */
function createZodPropertyAssignmentAst(
  identifier: string,
  object: SchemaObject | ReferenceObject,
  required: boolean = true,
) {
  // Creates the property name for the AST node, either as an Identifier if it's a valid JavaScript
  // identifier (starts with a letter, underscore, or $ and contains only letters, numbers, underscores, or $),
  // or as a StringLiteral if it contains special characters
  const propertyName = /^[a-z_$][\w$]*$/i.test(identifier)
    ? ts.factory.createIdentifier(identifier)
    : ts.factory.createStringLiteral(identifier);

  const description = removeZodSchemaFromDescription(object.description);

  // For direct reference objects, use a getter
  if (isReferenceObject(object)) {
    const name = getSchemaNameFromRef(object.$ref);
    const node = ts.factory.createGetAccessorDeclaration(
      undefined,
      propertyName,
      [],
      undefined,
      ts.factory.createBlock(
        [
          ts.factory.createReturnStatement(
            ts.factory.createIdentifier(camelCase(`${c.SCHEMA_PREFIX}_${name}`)),
          ),
        ],
        true,
      ),
    );
    return applyComment(description, "single", node);
  }
  // For arrays with items that are references, also use getters
  else if (object.type === "array" && object.items && isReferenceObject(object.items)) {
    const refName = getSchemaNameFromRef(object.items.$ref);
    const node = ts.factory.createGetAccessorDeclaration(
      undefined,
      propertyName,
      [],
      undefined,
      ts.factory.createBlock(
        [
          ts.factory.createReturnStatement(
            ts.factory.createCallExpression(createZodPropertyAccessAst("array"), undefined, [
              ts.factory.createIdentifier(camelCase(`${c.SCHEMA_PREFIX}_${refName}`)),
            ]),
          ),
        ],
        true,
      ),
    );
    return applyComment(description, "single", node);
  } else {
    const node = ts.factory.createPropertyAssignment(
      propertyName,
      createZodSchemaAst(object, required),
    );
    return applyComment(description, "single", node);
  }
}

/**
 * Creates a variable statement exporting a zod schema.
 *
 * @param variableName - The name of the variable.
 * @param object - The schema object or reference object.
 * @returns A variable statement declaring the zod schema.
 *
 * @example
 * ```ts
 * export const mySchema = z.object({
 *   a: z.string(),
 *   b: z.number(),
 * })
 * ```
 */
function createZodVariableStatement(variableName: string, object: SchemaObject | ReferenceObject) {
  const statement = ts.factory.createVariableStatement(
    [ts.factory.createToken(ts.SyntaxKind.ExportKeyword)],
    ts.factory.createVariableDeclarationList(
      [
        ts.factory.createVariableDeclaration(
          ts.factory.createIdentifier(variableName),
          undefined,
          undefined,
          createZodSchemaAst(object),
        ),
      ],
      ts.NodeFlags.Const,
    ),
  );
  const description = removeZodSchemaFromDescription(object.description);

  return applyComment(description, "single", statement);
}

/**
 * Adds a default value to a zod call expression.
 *
 * @param object - The schema object or reference object.
 * @param callExpression - The existing call expression.
 * @returns A new CallExpression with the default value applied.
 */
function applyDefaultToZodExpression(object: SchemaObject, callExpression: CallExpression) {
  const defaultValue = object.default;
  if (defaultValue === undefined) {
    return callExpression;
  }
  const argumentNode = createLiteralExpression(defaultValue, {
    forceBigInt: isBigIntFormat(object.format),
  });

  return ts.factory.createCallExpression(
    ts.factory.createPropertyAccessExpression(
      callExpression,
      ts.factory.createIdentifier("default"),
    ),
    undefined,
    [argumentNode],
  );
}

/**
 * Marks a zod call expression as nullish or optional.
 *
 * @param required - If false, adds a nullish modifier to the zod type.
 * @param callExpression - The current call expression.
 * @returns The modified CallExpression.
 */
function applyRequiredToZodExpression(required: boolean, callExpression: CallExpression) {
  if (required) {
    return callExpression;
  }
  const identifier = getGlobalOptions().nullableMode;

  return ts.factory.createCallExpression(
    ts.factory.createPropertyAccessExpression(
      callExpression,
      ts.factory.createIdentifier(identifier),
    ),
    undefined,
    [],
  );
}

/**
 * Applies nullable property to a Zod expression based on schema object configuration
 *
 * @param object Schema object containing type and nullable information
 * @param callExpression The Zod call expression to modify
 * @returns Modified call expression with nullable method if applicable
 */
function applyNullableToZodExpression(object: SchemaObject, callExpression: CallExpression) {
  const hasType = object.type !== undefined;
  const isNullable = hasNullableProperty(object) && object.nullable;

  const identifier = getGlobalOptions().nullableMode;

  if (hasType && isNullable) {
    return ts.factory.createCallExpression(
      ts.factory.createPropertyAccessExpression(
        callExpression,
        ts.factory.createIdentifier(identifier),
      ),
      undefined,
      [],
    );
  }
  return callExpression;
}

/**
 * Adds constraints such as min, max, greater than, and less than to a zod call expression.
 *
 * @param object - An object containing the constraint values.
 * @param callExpression - The existing call expression.
 * @returns A new CallExpression with the constraints applied.
 */
function applyConstraintsToZodExpression(object: SchemaObject, callExpression: CallExpression) {
  const constraints = [
    { prop: "minItems", method: "min" },
    { prop: "maxItems", method: "max" },
    { prop: "minLength", method: "min" },
    { prop: "maxLength", method: "max" },
    { prop: "minimum", method: object.exclusiveMinimum ? "gt" : "gte" },
    { prop: "maximum", method: object.exclusiveMaximum ? "lt" : "lte" },
  ];

  const forceBigInt = isBigIntFormat(object.format);

  let currentExpression = callExpression;
  for (const { prop, method } of constraints) {
    // biome-ignore lint/suspicious/noExplicitAny: Allow any on indexed access because OpenAPI constraint fields are typed as unknown
    if ((object as any)[prop] !== undefined) {
      currentExpression = ts.factory.createCallExpression(
        ts.factory.createPropertyAccessExpression(
          currentExpression,
          ts.factory.createIdentifier(method),
        ),
        undefined,
        // biome-ignore lint/suspicious/noExplicitAny: OpenAPI schema fields may include numeric constraints typed as unknown
        [createLiteralExpression((object as any)[prop], { forceBigInt })],
      );
    }
  }

  return currentExpression;
}

/**
 * Merges additional schemas into a given Zod call expression using the `merge` method.
 *
 * @param object - The OpenAPI schema object which may contain an `allOf` array.
 * @param callExpression - The existing Zod call expression that may be merged with additional schemas.
 * @returns A new CallExpression representing the result of merging the provided schemas.
 */
function applyMergeToZodExpression(object: SchemaObject, callExpression: CallExpression) {
  const allOf = object.allOf;
  if (!allOf?.length) {
    return callExpression;
  }

  let mergedExpression: CallExpression | Identifier = callExpression;
  for (const schema of allOf) {
    const schemaExpression = createZodSchemaAst(schema);

    if (isObjectExpression(callExpression)) {
      mergedExpression = ts.factory.createCallExpression(
        ts.factory.createPropertyAccessExpression(
          mergedExpression,
          ts.factory.createIdentifier("merge"),
        ),
        undefined,
        [schemaExpression],
      );
    } else {
      mergedExpression = schemaExpression;
    }
  }

  return mergedExpression as CallExpression;
}

/**
 * Applies a comment to a given TypeScript AST node.
 *
 * @template T - The type of the AST node, extending from the base Node type.
 * @param comment - The comment text to be added. If undefined, no comment is added.
 * @param line - Specifies the type of comment: 'single' for single-line or 'multiple' for multi-line.
 * @param node - The TypeScript AST node to which the comment will be applied.
 * @returns The modified AST node with the comment applied.
 */
function applyComment<T extends Node>(comment: string, line: "single" | "multiple", node: T) {
  if (!comment) {
    return node;
  }
  const kind =
    line === "single"
      ? ts.SyntaxKind.SingleLineCommentTrivia
      : ts.SyntaxKind.MultiLineCommentTrivia;

  const text =
    line === "single"
      ? ` ${comment.replace(/\r?\n|\r/g, "")}`
      : ` ${comment.replace(/\*\//g, "*\\/")}`;

  return ts.addSyntheticLeadingComment(node, kind, text, true);
}

/**
 * Checks if a schema object or any of its children contain a ReferenceObject.
 *
 * @param object - The schema object to check for references.
 * @returns A boolean indicating if there is a reference object.
 */
/**
 * Checks if a schema object contains any reference objects by recursively traversing its structure.
 * This includes references in nested objects, arrays, and other complex structures.
 *
 * @param object - The schema object to check for references
 * @returns True if the schema contains any reference objects, false otherwise
 */
function hasReferenceObject(object: SchemaObject): boolean {
  const checkForReferences = (schema: SchemaObject | ReferenceObject): boolean => {
    if (isReferenceObject(schema)) {
      return true;
    }
    if (!isReferenceObject(schema)) {
      if (schema.allOf?.some((item) => checkForReferences(item))) {
        return true;
      }
      if (schema.anyOf?.some((item) => checkForReferences(item))) {
        return true;
      }
      if (schema.oneOf?.some((item) => checkForReferences(item))) {
        return true;
      }
      if (schema.items && checkForReferences(schema.items)) {
        return true;
      }
      if (schema.properties) {
        for (const prop of Object.values(schema.properties)) {
          if (checkForReferences(prop)) return true;
        }
      }
      if (schema.additionalProperties && typeof schema.additionalProperties !== "boolean") {
        if (checkForReferences(schema.additionalProperties)) {
          return true;
        }
      }
      if (schema.not && checkForReferences(schema.not)) {
        return true;
      }
      if (schema.propertyNames && checkForReferences(schema.propertyNames)) {
        return true;
      }
    }

    return false;
  };

  return checkForReferences(object);
}

/**
 * Determines if a given CallExpression represents an object creation.
 *
 * This function checks if the call expression corresponds to property access
 * with the name 'object', indicating the use of an 'object' expression.
 *
 * @param callExpression - The CallExpression to evaluate.
 * @returns True if the CallExpression is an object expression; otherwise, false.
 */
function isObjectExpression(callExpression: CallExpression) {
  const kind = callExpression.expression.kind;
  // biome-ignore lint/suspicious/noExplicitAny: Allow unsafe access to name.text on PropertyAccessExpression
  const text = (callExpression.expression as any)?.name?.text;
  return kind === ts.SyntaxKind.PropertyAccessExpression && text === "object";
}

/**
 * Checks if a description contains an doc extended notation.
 * The extended notation is recognized if it contains 'zod:' followed by the schema definition.
 *
 * @param description - The description string to check.
 * @returns True if the description contains extended zod notation; otherwise, false.
 */
function isDocExtendedNotation(description: string | undefined) {
  if (!description) {
    return false;
  }
  return description.split("zod: ").length >= 2;
}

/**
 * Type guard to determine if an object is a ParameterObject.
 *
 * This function checks if the provided object is a ParameterObject
 * rather than a ReferenceObject. It does this by checking if the
 * object is not a ReferenceObject.
 *
 * @param object - The object to check, which can be either a ReferenceObject or a ParameterObject.
 * @returns True if the object is a ParameterObject; otherwise, false.
 */
function isParameterObject(object: ReferenceObject | ParameterObject): object is ParameterObject {
  return !isReferenceObject(object);
}

/**
 * Checks if the provided object is a SchemaObject that represents a nullable type
 * without a specific type property. This is used to identify schema objects that
 * should be treated as nullable in the OpenAPI specification.
 *
 * @param object - The object to check, which can be either a ReferenceObject or a SchemaObject.
 * @returns True if the object is a SchemaObject with nullable=true and no type property; otherwise, false.
 */
function hasNullableProperty(
  object: ReferenceObject | SchemaObject,
): object is NullableSchemaObject {
  if (!isSchemaObject(object)) {
    return false;
  }

  const nsObject = object as NullableSchemaObject;

  if (nsObject.nullable !== undefined) {
    return true;
  }
  if (Array.isArray(nsObject.type) && nsObject.type.includes("null")) {
    return true;
  }
  return false;
}

/**
 * Extracts the Zod schema portion from a documentation's extended notation.
 * The extended notation is recognized if it contains 'zod:' followed by the schema definition.
 *
 * @param description - The description string containing the Zod extended notation.
 * @returns The extracted Zod schema as a string if available; otherwise, an empty string.
 *
 * @example
 * ```ts
 * const description = "This is an example description. zod: string().min(1)"
 * const extracted = extractZodSchemaFromDescription(description)
 * // -> "string().min(1)"
 * ```
 */
function extractZodSchemaFromDescription(description: string | undefined) {
  const parts = description?.split("zod: ") ?? "";
  return parts.length < 2 ? "" : parts[1].trim();
}

/**
 * Removes the Zod schema from the description and returns the remaining string.
 *
 * @param description - The description string containing the Zod extended notation.
 * @returns The description without the Zod schema portion.
 *
 * @example
 * ```ts
 * const description = "This is an example description. zod: string().min(1)"
 * const result = removeZodSchemaFromDescription(description)
 * // -> "This is an example description."
 * ```
 */
function removeZodSchemaFromDescription(description: string | undefined) {
  return description?.split("zod: ")[0].trim() ?? "";
}

/**
 * Prints an array of TypeScript AST nodes as strings.
 *
 * @param ast - An array of TypeScript AST nodes to be printed.
 * @returns A string representation of the given AST nodes.
 */
function printAst(ast: Node[]) {
  const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });
  const file = ts.createSourceFile("", "", ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  const result = ast.map((node) => printer.printNode(ts.EmitHint.Unspecified, node, file));
  return result.join(EOL + EOL);
}

export default {
  toValidIdentifier,
  getSchemaNameFromRef,
  createZodImportAst,
  createZodPropertyAccessAst,
  createZodSchemaAst,
  createZodPropertyAssignmentAst,
  createZodVariableStatement,
  applyDefaultToZodExpression,
  applyRequiredToZodExpression,
  applyNullableToZodExpression,
  applyConstraintsToZodExpression,
  applyMergeToZodExpression,
  applyComment,
  hasReferenceObject,
  isObjectExpression,
  isDocExtendedNotation,
  isParameterObject,
  extractZodSchemaFromDescription,
  removeZodSchemaFromDescription,
  printAst,
};
