import type { Node } from "typescript";
import * as ts from "typescript";
import c from "../constants.js";

/**
 * Checks if a description contains an doc extended notation.
 * The extended notation is recognized if it contains 'zod:' followed by the schema definition.
 *
 * @param description - The description string to check.
 * @returns True if the description contains extended zod notation; otherwise, false.
 */
export function isDocExtendedNotation(description: string | undefined) {
  if (!description) {
    return false;
  }
  return description.split(c.ZOD_EXTENDED_PREFIX).length >= 2;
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
export function extractZodSchemaFromDescription(description: string | undefined) {
  const parts = description?.split(c.ZOD_EXTENDED_PREFIX) ?? "";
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
export function removeZodSchemaFromDescription(description: string | undefined) {
  return description?.split(c.ZOD_EXTENDED_PREFIX)[0].trim() ?? "";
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
export function applyComment<T extends Node>(comment: string, line: "single" | "multiple", node: T) {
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
