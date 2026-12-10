import { describe, expect, it, vi } from "vitest";

const setCookie = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: setCookie }),
  headers: async () => new Headers({ "x-forwarded-for": "10.9.9.9" }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { loginAction } from "@/lib/auth";

function attempt(password: string) {
  const fd = new FormData();
  fd.set("password", password);
  return loginAction(null, fd);
}

describe("dashboard login", () => {
  it("blocks further attempts after ten, even with the right password", async () => {
    process.env.ADMIN_SECRET = "right";
    for (let i = 0; i < 10; i++) expect((await attempt("wrong"))?.error).toBe("Invalid password");
    expect((await attempt("right"))?.error).toMatch(/Too many attempts/);
    expect(setCookie).not.toHaveBeenCalled();
  });
});
