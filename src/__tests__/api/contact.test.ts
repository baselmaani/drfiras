import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.hoisted(() => vi.fn());
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
vi.mock("@/lib/settings", () => ({
  DEFAULT_SETTINGS: {},
  getSettings: async () => ({ smtpHost: "h", smtpUser: "u@clinic.test", smtpPass: "p", formEmail: "clinic@clinic.test" }),
}));

import { POST } from "@/app/api/contact/route";

let ip = 0;
beforeEach(() => {
  ip += 1;
  sendMail.mockReset().mockResolvedValue({});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

function post(body: unknown) {
  return POST(
    new Request("http://x/api/contact", {
      method: "POST",
      headers: { "x-forwarded-for": `10.0.0.${ip}` },
      body: JSON.stringify(body),
    }) as never,
  );
}
const lead = { name: "Jane", phone: "+971501234567", email: "jane@example.com", message: "Hello" };

describe("contact form", () => {
  it("emails the clinic, then the visitor", async () => {
    expect((await post(lead)).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: "clinic@clinic.test", replyTo: { name: "Jane", address: "jane@example.com" } });
    expect(sendMail.mock.calls[1][0].to).toEqual({ name: "Jane", address: "jane@example.com" });
  });

  it("escapes visitor text and keeps it out of the auto-reply", async () => {
    await post({ ...lead, name: "<b>x</b>", message: '<a href="http://evil.test">click</a>' });
    const [clinic, visitor] = sendMail.mock.calls.map((c) => c[0].html as string);
    expect(clinic).not.toContain("<a href=\"http://evil.test\"");
    expect(clinic).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(visitor).not.toContain("x</b>");
    expect(visitor).not.toContain("evil.test");
  });

  it("never lets a name add recipients or header lines", async () => {
    await post({ ...lead, name: "a@evil.test,\r\nBcc: b@evil.test" });
    expect(sendMail.mock.calls[1][0].to.address).toBe("jane@example.com");
    expect(sendMail.mock.calls[0][0].subject).not.toMatch(/[\r\n]/);
  });

  it("rejects an email field holding several addresses", async () => {
    expect((await post({ ...lead, email: "a@evil.test, b@evil.test" })).status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("still succeeds when only the auto-reply fails", async () => {
    sendMail.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("bad address"));
    expect((await post(lead)).status).toBe(200);
  });

  it("reports an error when the clinic email fails", async () => {
    sendMail.mockRejectedValueOnce(new Error("smtp down"));
    expect((await post(lead)).status).toBe(500);
  });

  it("accepts just a name and phone, with no auto-reply", async () => {
    expect((await post({ name: "Jane", phone: "050", email: "", message: "" })).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].replyTo).toBeUndefined();
    expect((await post({ name: " ", phone: "050" })).status).toBe(400);
  });

  it("flags honeypot messages and limits repeats", async () => {
    await post({ ...lead, hp_extra_field: "bot" });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].subject).toContain("[Possible spam]");
    for (let i = 0; i < 4; i++) await post(lead);
    expect((await post(lead)).status).toBe(429);
  });
});
