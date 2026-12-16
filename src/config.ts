import type { z } from "zod";

/** Parses one operator setting and reports only its name on invalid or ambiguous input. */
export function readJsonSetting<T>(
  schema: z.ZodType<T>,
  raw: string,
  name: string,
): T {
  try {
    const value: unknown = JSON.parse(raw);
    // Syntax is already validated. Consume complete string literals (including values)
    // so braces or escaped quotes inside strings never affect object scope.
    const scopes: Set<string>[] = [];
    for (const match of raw.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}]/g)) {
      if (match[0] === "{") scopes.push(new Set());
      else if (match[0] === "}") scopes.pop();
      else if (match[1] && match[2]) {
        const key: string = JSON.parse(match[1]);
        const object = scopes.at(-1);
        if (!object || object.has(key)) throw new Error();
        object.add(key);
      }
    }
    return schema.parse(value);
  } catch {
    throw new Error("Invalid " + name);
  }
}

/** Reads a decimal TCP listener port without enabling ephemeral port selection. */
export function readPort(raw = "8080"): number {
  if (!/^[1-9][0-9]{0,4}$/.test(raw) || Number(raw) > 65535)
    throw new Error("Invalid GATEWAY_PORT");
  return Number(raw);
}
