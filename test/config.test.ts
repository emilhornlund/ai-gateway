import { expect, it } from "vitest";
import { readPort } from "../src/config.js";

it("keeps the default listener and accepts decimal TCP ports", () => {
  expect(readPort()).toBe(8080);
  for (const port of [1, 8081, 65535])
    expect(readPort(String(port))).toBe(port);
});

it.each(["", "0", "01", "-1", "65536", "1.5", "1e2", " 80", "invalid"])(
  "rejects an invalid listener port (%s)",
  (raw) => {
    expect(() => readPort(raw)).toThrow(/^Invalid GATEWAY_PORT$/);
  },
);
