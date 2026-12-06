import { z } from "zod";
import { GatewayError } from "./contracts.js";
function invalid(): never {
  throw new GatewayError("INVALID_REQUEST");
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
/** Converts a bounded tree of JSON Schema keywords into an independent strict validator. */
export function outputValidator(schema: Record<string, unknown>) {
  let nodes = 0;
  function build(node: unknown, depth: number): z.ZodType {
    if (!record(node) || ++nodes > 64 || depth > 8) return invalid();
    const keys = Object.keys(node);
    if (node.type === "object") {
      if (
        keys.some(
          (k) =>
            ![
              "type",
              "properties",
              "required",
              "additionalProperties",
            ].includes(k),
        ) ||
        node.additionalProperties !== false ||
        !record(node.properties) ||
        !Array.isArray(node.required)
      )
        return invalid();
      const entries = Object.entries(node.properties);
      if (
        entries.length > 32 ||
        node.required.length !== entries.length ||
        new Set(node.required).size !== entries.length
      )
        return invalid();
      const shape: Record<string, z.ZodType> = {};
      for (const [key, child] of entries) {
        if (
          !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key) ||
          key in Object.prototype ||
          key === "prototype" ||
          !node.required.includes(key)
        )
          return invalid();
        shape[key] = build(child, depth + 1);
      }
      return z.strictObject(shape);
    }
    if (node.type === "array") {
      if (keys.length !== 2 || !Object.hasOwn(node, "items")) return invalid();
      return z.array(build(node.items, depth + 1));
    }
    if (keys.length !== 1) return invalid();
    switch (node.type) {
      case "string":
        return z.string();
      case "boolean":
        return z.boolean();
      case "integer":
        return z.int();
      case "number":
        return z.number();
      default:
        return invalid();
    }
  }
  if (schema.type !== "object") return invalid();
  return build(schema, 1);
}
