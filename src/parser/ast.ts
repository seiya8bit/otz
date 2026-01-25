import { EOL } from "node:os";
import camelCase from "camelcase";
import type { ReferenceObject, SchemaObject, SchemaObjectType } from "openapi3-ts/oas31";
import { isReferenceObject } from "openapi3-ts/oas31";
import type { CallExpression, Identifier, Node } from "typescript";
import * as ts from "typescript";
import c from "../constants.js";
import type { ZodType } from "../mapping/zod.js";
import { getNumberType, getStringType } from "../mapping/zod.js";
import { getSchemaNameFromRef, toValidIdentifier } from "./astUtils.js";
import {
  applyComment,
  extractZodSchemaFromDescription,
  isDocExtendedNotation,
  removeZodSchemaFromDescription,
} from "./descriptionUtils.js";
import { hasNullableProperty, hasReferenceObject, isObjectExpression, isParameterObject } from "./typeGuards.js";
import {
  applyConstraintsToZodExpression,
  applyDefaultToZodExpression,
  applyNullableToZodExpression,
  applyRequiredToZodExpression,
} from "./zodModifiers.js";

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
        const type = getNumberType(object.format, object.type);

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
        const type = getStringType(object.format);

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
    expression = applyAdditionalPropertiesToZodExpression(object, expression);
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

function applyAdditionalPropertiesToZodExpression(
  object: SchemaObject,
  callExpression: CallExpression,
) {
  if (object.type !== "object") {
    return callExpression;
  }

  const additional = object.additionalProperties;
  if (additional === undefined) {
    return callExpression;
  }

  const hasProperties = Object.keys(object.properties ?? {}).length > 0;

  if (additional === false) {
    return ts.factory.createCallExpression(
      ts.factory.createPropertyAccessExpression(
        callExpression,
        ts.factory.createIdentifier("strict"),
      ),
      undefined,
      [],
    );
  }

  const additionalSchema =
    additional === true
      ? ts.factory.createCallExpression(createZodPropertyAccessAst("unknown"), undefined, [])
      : createZodSchemaAst(additional);

  if (!hasProperties) {
    return ts.factory.createCallExpression(createZodPropertyAccessAst("record"), undefined, [
      additionalSchema,
    ]);
  }

  return ts.factory.createCallExpression(
    ts.factory.createPropertyAccessExpression(
      callExpression,
      ts.factory.createIdentifier("catchall"),
    ),
    undefined,
    [additionalSchema],
  );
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
  let hasMergeBase = isObjectExpression(callExpression);

  for (const schema of allOf) {
    const schemaExpression = createZodSchemaAst(schema);

    if (hasMergeBase) {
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
      hasMergeBase = true;
    }
  }

  return mergedExpression as CallExpression;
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
