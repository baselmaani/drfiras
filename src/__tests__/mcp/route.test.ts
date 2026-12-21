import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createFakeDb } from "./fakeDb";

const fake = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof createFakeDb> }));
vi.mock("@/lib/db", async () => {
  const { createFakeDb } = await import("./fakeDb");
  fake.db = createFakeDb();
  return { db: fake.db };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (path: string) => ({ url: `https://store.public.blob.vercel-storage.com/${path}` })),
  del: vi.fn(),
}));

import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { POST } from "@/app/api/mcp/route";
import { exchangeCode, issueAuthCode, pkceChallenge, registerClient, validateAuthorizeRequest } from "@/lib/mcp/oauth";

const ORIGIN = "http://localhost:3000";
const REDIRECT = "https://chatgpt.com/cb";
const VERIFIER = "v".repeat(50);

async function accessToken() {
  const client = await registerClient({ client_name: "ChatGPT", redirect_uris: [REDIRECT] });
  const params = await validateAuthorizeRequest(
    new URLSearchParams({
      client_id: String(client.id),
      redirect_uri: REDIRECT,
      response_type: "code",
      code_challenge: pkceChallenge(VERIFIER),
      code_challenge_method: "S256",
    }),
    ORIGIN
  );
  const code = await issueAuthCode(params);
  const tokens = await exchangeCode({ code, clientId: String(client.id), redirectUri: REDIRECT, codeVerifier: VERIFIER });
  return tokens.access_token;
}

let rpcId = 0;
async function rpc(method: string, params: unknown, token?: string) {
  const res = await POST(
    new Request(`${ORIGIN}/api/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
    })
  );
  const text = await res.text();
  // Streamable HTTP may answer as an SSE stream: take the JSON from the data: line.
  const json = text.startsWith("{") ? text : text.split("\n").find((l) => l.startsWith("data:"))?.slice(5);
  return { status: res.status, headers: res.headers, body: json ? JSON.parse(json) : null };
}

describe("/api/mcp", () => {
  beforeEach(() => {
    fake.db.reset();
    process.env.ADMIN_SECRET = "secret";
    process.env.MCP_ENABLED = "true";
  });

  it("is invisible when switched off", async () => {
    process.env.MCP_ENABLED = "false";
    expect((await rpc("tools/list", {})).status).toBe(404);
  });

  it("asks for OAuth without a token", async () => {
    const res = await rpc("tools/list", {});
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(
      `resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/api/mcp"`
    );
  });

  it("lists tools and runs a write, refreshing the public cache", async () => {
    const token = await accessToken();
    await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }, token);

    const list = await rpc("tools/list", {}, token);
    const names = list.body.result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(["get_site_overview", "create_content", "update_settings", "delete_media", "restore_revision"])
    );

    const created = await rpc(
      "tools/call",
      { name: "create_content", arguments: { type: "post", fields: { title: "Hello", content: "<p>Hi</p>" } } },
      token
    );
    expect(created.body.result.isError).toBeFalsy();
    expect(JSON.parse(created.body.result.content[0].text).liveUrl).toBe("https://drfiraszoghieb.com/blog/hello");
    expect(fake.db.post.rows()).toHaveLength(1);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("does not refresh the cache for read-only tools", async () => {
    const token = await accessToken();
    const res = await rpc("tools/call", { name: "list_content", arguments: { type: "post" } }, token);
    expect(res.body.result.isError).toBeFalsy();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  describe("direct image upload", () => {
    beforeEach(() => vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_secret"));
    afterEach(() => vi.unstubAllEnvs());

    const call = async (name: string, args: unknown, token?: string) => {
      const res = await rpc("tools/call", { name, arguments: args }, token);
      const result = res.body?.result;
      const text: string = result?.content?.[0]?.text ?? "";
      return { res, isError: Boolean(result?.isError || res.body?.error), text, data: () => JSON.parse(text) };
    };
    const webp = async () =>
      (await sharp({ create: { width: 48, height: 48, channels: 3, background: "white" } }).webp().toBuffer()).toString("base64");

    it("lists both tools with the shapes ChatGPT needs, and describes the workflow", async () => {
      const token = await accessToken();
      type Tool = { name: string; _meta: Record<string, unknown>; inputSchema: { required: string[]; properties: Record<string, never> } };
      const tools: Tool[] = (await rpc("tools/list", {}, token)).body.result.tools;
      const byName = (name: string) => tools.find((t) => t.name === name)!;

      const base64 = byName("upload_media_base64");
      expect(base64.inputSchema.required.sort()).toEqual(["base64", "mimeType", "name"]);
      expect(base64.inputSchema.properties.mimeType).toMatchObject({ enum: ["image/jpeg", "image/png", "image/webp", "image/avif"] });

      const file = byName("upload_media_file");
      expect(file._meta["openai/fileParams"]).toEqual(["file"]);
      expect(file._meta.securitySchemes).toBeDefined();
      const schema = file.inputSchema.properties.file as { type: string; required: string[]; properties: object };
      expect(schema.type).toBe("object");
      expect(schema.required.sort()).toEqual(["download_url", "file_id"]);
      expect(Object.keys(schema.properties).sort()).toEqual(["download_url", "file_id", "file_name", "mime_type"]);
      expect(byName("upload_media_from_url")).toBeDefined();

      const { images } = (await call("get_site_overview", {}, token)).data();
      expect(JSON.stringify(images)).toMatch(/upload_media_file.*upload_media_base64.*update_content.*heroImage.*ogImage/);
    });

    it("needs a login", async () => {
      const { res } = await call("upload_media_base64", { name: "a", mimeType: "image/webp", base64: await webp() });
      expect(res.status).toBe(401);
      expect(fake.db.mediaFile.rows()).toHaveLength(0);
    });

    it("uploads, records the file, and assigns it to a service only when asked", async () => {
      const token = await accessToken();
      const service = await fake.db.service.create({
        data: { title: "Veneers", slug: "veneers", description: "Thin shells", heroImage: "/old.jpg", ogImage: null, published: false },
      });
      const before = { ...fake.db.service.rows()[0] };

      const uploaded = await call("upload_media_base64", { name: "Porcelain Veneers", mimeType: "image/webp", base64: await webp() }, token);
      expect(uploaded.isError).toBe(false);
      const { id, url } = uploaded.data();
      expect(url).toBe("https://store.public.blob.vercel-storage.com/porcelain-veneers.webp");
      expect(fake.db.mediaFile.rows()).toMatchObject([{ id, url, name: "porcelain-veneers.webp", mimeType: "image/webp" }]);
      expect(fake.db.mcpAuditLog.rows()).toMatchObject([{ tool: "upload_media_base64", entity: "media_file" }]);
      expect(fake.db.service.rows()[0]).toEqual(before);

      const saved = await call("update_content", { type: "service", id: "veneers", fields: { heroImage: url, ogImage: url } }, token);
      expect(saved.data().changed.sort()).toEqual(["heroImage", "ogImage"]);
      const { record } = (await call("get_content", { type: "service", id: service.id }, token)).data();
      expect(record).toMatchObject({ heroImage: url, ogImage: url, title: "Veneers", description: "Thin shells" });
      expect((await call("get_media_usage", { id }, token)).data().usedBy).toEqual([`service #${service.id} "Veneers"`]);
    });

    it("never repeats the image data in an error", async () => {
      const token = await accessToken();
      const data = await webp();
      for (const args of [
        { name: "a", mimeType: "image/png", base64: data },
        { name: "a", mimeType: "image/gif", base64: data },
        { name: "a", mimeType: "image/webp", base64: `${data}!` },
        { name: "a", mimeType: "image/webp", base64: data, folderId: "x" },
        { mimeType: "image/webp", base64: data },
      ]) {
        const { res, isError } = await call("upload_media_base64", args, token);
        expect(isError).toBe(true);
        expect(JSON.stringify(res.body)).not.toContain(data.slice(0, 24));
      }
      expect(fake.db.mediaFile.rows()).toHaveLength(0);
    });

    it("isn't cut short by the MCP library's 4 MiB body limit", async () => {
      const token = await accessToken();
      const noise = await sharp(randomBytes(1500 * 1500 * 3), { raw: { width: 1500, height: 1500, channels: 3 } }).png().toBuffer();
      expect(noise.length).toBeGreaterThan(5 * 1024 * 1024);
      const result = await call("upload_media_base64", { name: "big", mimeType: "image/png", base64: noise.toString("base64") }, token);
      expect(result.isError).toBe(false);
      expect(result.data().size).toBe(noise.length);
    });
  });
});
