import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src";

describe("BLUTEK contact mailer", () => {
  it("rejects non-POST requests", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("http://example.com"), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(405);
    expect(await response.json()).toMatchObject({ ok: false, message: "Method not allowed." });
  });

  it("rejects POST requests when the shared secret is unavailable", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("http://example.com", { method: "POST" }), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(401);
  });
});
