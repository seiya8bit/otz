import consola from "consola";
import type { ObjectLiteralElementLike } from "typescript";
import * as ts from "typescript";
import c from "../constants.js";
import helper from "./helper.js";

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
export function toValidIdentifier(str: string) {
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
export function getSchemaNameFromRef($ref: string) {
  if (!$ref.startsWith(c.REF_PREFIX)) {
    consola.warn(`$ref does not start with the expected path \`${c.REF_PREFIX}\`.`);
  }
  return $ref.split("/").pop() ?? "";
}

export function createLiteralExpression(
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
