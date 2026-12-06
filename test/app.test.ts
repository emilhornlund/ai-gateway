import { expect, it } from "vitest";
import { createApp } from "../src/app.js";

it("reports process liveness without authentication or provider setup", async () => {
  const app = createApp();
  try {
    const response = await app.inject("/api/v1/health");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  } finally {
    await app.close();
  }
});
