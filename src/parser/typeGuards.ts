import type { ParameterObject, ReferenceObject, SchemaObject } from "openapi3-ts/oas31";
import { isReferenceObject, isSchemaObject } from "openapi3-ts/oas31";
import type { CallExpression } from "typescript";
import * as ts from "typescript";

type NullableSchemaObject = SchemaObject & { nullable: boolean };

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
export function isParameterObject(
  object: ReferenceObject | ParameterObject,
): object is ParameterObject {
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
export function hasNullableProperty(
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
 * Determines if a given CallExpression represents an object creation.
 *
 * This function checks if the call expression corresponds to property access
 * with the name 'object', indicating the use of an 'object' expression.
 *
 * @param callExpression - The CallExpression to evaluate.
 * @returns True if the CallExpression is an object expression; otherwise, false.
 */
export function isObjectExpression(callExpression: CallExpression) {
  const kind = callExpression.expression.kind;
  const text = (callExpression.expression as any)?.name?.text;
  return kind === ts.SyntaxKind.PropertyAccessExpression && text === "object";
}

/**
 * Collects all child schemas from a SchemaObject.
 *
 * @param schema - The schema object to collect children from
 * @returns An array of child schema objects and reference objects
 */
function collectChildren(schema: SchemaObject): (SchemaObject | ReferenceObject)[] {
  return [
    ...(schema.allOf ?? []),
    ...(schema.anyOf ?? []),
    ...(schema.oneOf ?? []),
    ...(schema.items ? [schema.items] : []),
    ...Object.values(schema.properties ?? {}),
    ...(typeof schema.additionalProperties === "object" ? [schema.additionalProperties] : []),
    ...(schema.not ? [schema.not] : []),
    ...(schema.propertyNames ? [schema.propertyNames] : []),
  ];
}

/**
 * Checks if a schema object contains any reference objects by recursively traversing its structure.
 * This includes references in nested objects, arrays, and other complex structures.
 *
 * @param object - The schema object to check for references
 * @returns True if the schema contains any reference objects, false otherwise
 */
export function hasReferenceObject(object: SchemaObject): boolean {
  const checkForReferences = (schema: SchemaObject | ReferenceObject): boolean => {
    if (isReferenceObject(schema)) {
      return true;
    }
    return collectChildren(schema).some((child) => checkForReferences(child));
  };

  return checkForReferences(object);
}
