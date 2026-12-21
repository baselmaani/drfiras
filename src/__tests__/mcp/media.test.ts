import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import sharp from "sharp";
import type { createFakeDb } from "./fakeDb";

const fake = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof createFakeDb> }));
vi.mock("@/lib/db", async () => {
  const { createFakeDb } = await import("./fakeDb");
  fake.db = createFakeDb();
  return { db: fake.db };
});
vi.mock("@vercel/blob", () => ({ put: vi.fn(), del: vi.fn() }));
const dns = vi.hoisted(() => ({ address: "93.184.216.34" }));
vi.mock("node:dns/promises", () => {
  const lookup = async () => [{ address: dns.address, family: 4 }];
  return { lookup, default: { lookup } };
});

import { del, put } from "@vercel/blob";
import { ToolError } from "@/lib/mcp/errors";
import { uploadFromBase64, uploadFromFile, uploadFromUrl, type UploadType } from "@/lib/mcp/media";

const TOKEN = "vercel_blob_rw_secret";
const LINK = "https://files.example.com/image?sig=private-signature";
const actor = { tool: "test", clientName: "Test" };
const picture = (format: "jpeg" | "png" | "webp" | "avif" | "gif") =>
  sharp({ create: { width: 48, height: 48, channels: 3, background: "#c08040" } })[format]().toBuffer();

const upload = (bytes: Buffer | string, mimeType: UploadType = "image/png", extra: { name?: string; folderId?: number | null } = {}) =>
  uploadFromBase64(actor, {
    name: "Veneers",
    mimeType,
    base64: typeof bytes === "string" ? bytes : bytes.toString("base64"),
    ...extra,
  });

/** The upload must fail with a clear message, store nothing, and leak nothing. */
async function refused(run: Promise<unknown>, message: RegExp, payload?: string) {
  const error = await run.then(
    () => null,
    (e: unknown) => e
  );
  expect(error).toBeInstanceOf(ToolError);
  const text = (error as Error).message;
  expect(text).toMatch(message);
  expect(text.length).toBeLessThan(200);
  for (const secret of [TOKEN, LINK, "private-signature", ...(payload ? [payload.slice(0, 24)] : [])]) expect(text).not.toContain(secret);
  expect(put).not.toHaveBeenCalled();
  expect(fake.db.mediaFile.rows()).toHaveLength(0);
}

beforeEach(() => {
  fake.db.reset();
  dns.address = "93.184.216.34";
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", TOKEN);
  vi.mocked(put).mockImplementation(
    async (path) => ({ url: `https://store.public.blob.vercel-storage.com/${path.replace(".", "-x1.")}` }) as never
  );
  vi.mocked(del).mockResolvedValue(undefined as never);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("upload_media_base64", () => {
  it.each(["jpeg", "png", "webp", "avif"] as const)("stores %s, raw and as a data URL", async (format) => {
    const bytes = await picture(format);
    const mimeType = `image/${format}` as UploadType;
    const ext = format === "jpeg" ? "jpg" : format;

    const result = await upload(bytes, mimeType);
    expect(result).toMatchObject({
      id: 1,
      url: `https://store.public.blob.vercel-storage.com/veneers-x1.${ext}`,
      name: `veneers.${ext}`,
      mimeType,
      size: bytes.length,
      folderId: null,
    });
    const [path, stored, options] = vi.mocked(put).mock.calls[0];
    expect(path).toBe(`veneers.${ext}`);
    expect(bytes.equals(stored as Buffer)).toBe(true);
    expect(options).toMatchObject({ access: "public", contentType: mimeType, addRandomSuffix: true });
    expect(fake.db.mediaFile.rows()[0]).toMatchObject({ id: 1, url: result.url, mimeType, size: bytes.length });
    expect(fake.db.mcpAuditLog.rows()[0]).toMatchObject({ entity: "media_file", entityId: "1" });

    await upload(`data:${mimeType};base64,${bytes.toString("base64")}`, mimeType, { name: "Second" });
    expect(bytes.equals(vi.mocked(put).mock.calls[1][1] as Buffer)).toBe(true);
  });

  it("refuses anything that is not clean base64", async () => {
    const good = (await picture("png")).toString("base64");
    await refused(upload(`${good.slice(0, 40)}!*${good.slice(42)}`), /not valid/, good);
    await refused(upload(`${good.slice(0, 40)}\n${good.slice(40)}`), /not valid/, good);
    await refused(upload(good.replace(/=*$/, "") + "==="), /not valid/, good);
    await refused(upload(good.replace(/\+/g, "-").replace(/\//g, "_") + "-_"), /not valid/, good);
    await refused(upload("   "), /empty/);
    await refused(upload("data:image/png;base64,"), /empty/);
    await refused(upload(`data:image/png,${good}`), /data URL must look like/, good);
  });

  it("refuses a type that doesn't match the data URL or the image itself", async () => {
    const png = await picture("png");
    await refused(upload(`data:image/webp;base64,${png.toString("base64")}`), /doesn't match mimeType/);
    await refused(upload(png, "image/jpeg"), /really image\/png, not image\/jpeg/);
  });

  it("refuses other formats, damaged and cut-off images", async () => {
    await refused(upload(await picture("gif")), /not a JPEG, PNG, WebP or AVIF/);
    await refused(upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')), /not a JPEG/);
    for (const format of ["jpeg", "png", "webp", "avif"] as const) {
      const bytes = await picture(format);
      await refused(upload(bytes.subarray(0, bytes.length - 30), `image/${format}`), /damaged or incomplete/);
    }
    await refused(upload(Buffer.concat([(await picture("png")).subarray(0, 8), Buffer.from("<script>")])), /damaged/);
  });

  it("refuses images over 10 MB before decoding them", async () => {
    const encoded = Buffer.alloc(10 * 1024 * 1024 + 1).toString("base64");
    const decode = vi.spyOn(Buffer, "from");
    await refused(upload(encoded), /larger than 10 MB/);
    expect(decode).not.toHaveBeenCalled();
    decode.mockRestore();
    // Exactly 10 MB passes the size check (and then fails because it isn't an image).
    await refused(upload(Buffer.alloc(10 * 1024 * 1024)), /not a JPEG/);
  });

  it("refuses an image with too many pixels", async () => {
    const huge = await sharp({ create: { width: 10_000, height: 5_001, channels: 3, background: "white" } }).png().toBuffer();
    await refused(upload(huge), /too many pixels/);
  });

  it("checks the folder and the storage setup", async () => {
    const png = await picture("png");
    await refused(upload(png, "image/png", { folderId: 7 }), /No media folder with id 7/);
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    await refused(upload(png), /not configured/);
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", TOKEN);
    const folder = await fake.db.mediaFolder.create({ data: { name: "Services" } });
    expect((await upload(png, "image/png", { folderId: folder.id as number })).folderId).toBe(folder.id);
  });

  it("sanitises file names", async () => {
    const png = await picture("png");
    expect((await upload(png, "image/png", { name: "../../Évil name.php.png" })).name).toBe("vil-name-php.png");
    expect((await upload(png, "image/png", { name: "../..//" })).name).toBe("image.png");
  });

  it("removes the stored file when the media record can't be saved", async () => {
    vi.spyOn(fake.db.mediaFile, "create").mockRejectedValueOnce(new Error("db down"));
    await expect(upload(await picture("png"))).rejects.toThrow("db down");
    expect(del).toHaveBeenCalledWith("https://store.public.blob.vercel-storage.com/veneers-x1.png");
    expect(fake.db.mediaFile.rows()).toHaveLength(0);
  });
});

describe("upload_media_file", () => {
  const file = { download_url: LINK, file_name: "Generated Image.png" };
  const serve = (body: Buffer, headers: Record<string, string> = { "content-type": "application/octet-stream" }) => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array(body), { headers }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("downloads the file and takes its type from the bytes", async () => {
    const webp = await picture("webp");
    serve(webp);
    expect(await uploadFromFile(actor, { file })).toMatchObject({ name: "generated-image.webp", mimeType: "image/webp", size: webp.length });
    expect((await uploadFromFile(actor, { file, name: "Smile" })).name).toBe("smile.webp");
    expect(JSON.stringify(fake.db.mcpAuditLog.rows())).not.toContain("private-signature");
  });

  it("refuses private addresses, plain http, oversized files, failed downloads and non-images", async () => {
    const png = await picture("png");
    const fetchMock = serve(png);
    dns.address = "10.0.0.5";
    await refused(uploadFromFile(actor, { file }), /not allowed/);
    await refused(uploadFromFile(actor, { file: { download_url: LINK.replace("https", "http") } }), /Only https/);
    expect(fetchMock).not.toHaveBeenCalled();
    dns.address = "93.184.216.34";
    serve(Buffer.alloc(10 * 1024 * 1024 + 1));
    await refused(uploadFromFile(actor, { file }), /larger than 10 MB/);
    serve(Buffer.from("<html>expired</html>"), { "content-type": "image/png" });
    await refused(uploadFromFile(actor, { file }), /not a JPEG/);
    vi.stubGlobal("fetch", async () => new Response("gone", { status: 403 }));
    await refused(uploadFromFile(actor, { file }), /HTTP 403/);
  });
});

describe("upload_media_from_url", () => {
  it("still accepts GIF and returns the whole media record", async () => {
    const gif = await picture("gif");
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(gif), { headers: { "content-type": "image/gif" } }));
    const result = await uploadFromUrl(actor, { url: "https://example.com/pics/smile.gif" });
    expect(result).toMatchObject({ name: "smile.gif", mimeType: "image/gif", size: gif.length });
    expect(result).toHaveProperty("createdAt");
  });
});
