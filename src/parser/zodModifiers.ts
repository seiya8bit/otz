import type { SchemaObject } from "openapi3-ts/oas31";
import type { CallExpression } from "typescript";
import * as ts from "typescript";
import { getGlobalOptions } from "../globals.js";
import { isBigIntFormat } from "../mapping/zod.js";
import { createLiteralExpression } from "./astUtils.js";
import { hasNullableProperty } from "./typeGuards.js";

/**
 * Adds a default value to a zod call expression.
 *
 * @param object - The schema object or reference object.
 * @param callExpression - The existing call expression.
 * @returns A new CallExpression with the default value applied.
 */
export function applyDefaultToZodExpression(object: SchemaObject, callExpression: CallExpression) {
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
export function applyRequiredToZodExpression(required: boolean, callExpression: CallExpression) {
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
export function applyNullableToZodExpression(
  object: SchemaObject,
  callExpression: CallExpression,
) {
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
export function applyConstraintsToZodExpression(
  object: SchemaObject,
  callExpression: CallExpression,
) {
  const constraints = [
    { prop: "minItems", method: "min" },
    { prop: "maxItems", method: "max" },
    { prop: "minLength", method: "min" },
    { prop: "maxLength", method: "max" },
    { prop: "minimum", method: "gte" },
    { prop: "maximum", method: "lte" },
    { prop: "exclusiveMinimum", method: "gt" },
    { prop: "exclusiveMaximum", method: "lt" },
  ];

  const forceBigInt = isBigIntFormat(object.format);

  let currentExpression = callExpression;
  for (const { prop, method } of constraints) {
    if ((object as any)[prop] !== undefined) {
      currentExpression = ts.factory.createCallExpression(
        ts.factory.createPropertyAccessExpression(
          currentExpression,
          ts.factory.createIdentifier(method),
        ),
        undefined,
        [createLiteralExpression((object as any)[prop], { forceBigInt })],
      );
    }
  }

  if (object.type === "string" && object.pattern) {
    currentExpression = ts.factory.createCallExpression(
      ts.factory.createPropertyAccessExpression(
        currentExpression,
        ts.factory.createIdentifier("regex"),
      ),
      undefined,
      [
        ts.factory.createNewExpression(ts.factory.createIdentifier("RegExp"), undefined, [
          ts.factory.createStringLiteral(object.pattern),
        ]),
      ],
    );
  }

  return currentExpression;
}
