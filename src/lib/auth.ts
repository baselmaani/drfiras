"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, createSessionToken, safeNext } from "@/lib/session";
import { headersIp, rateLimit } from "@/lib/rateLimit";

// 10 password attempts per IP per 15 minutes
const LOGIN_ATTEMPTS = 10;
const LOGIN_WINDOW_SECONDS = 15 * 60;

export async function loginAction(
  prevState: { error: string } | null,
  formData: FormData
): Promise<{ error: string } | null> {
  const password = formData.get("password") as string;

  const secret = process.env.ADMIN_SECRET;

  if (!rateLimit(`login:${headersIp(await headers())}`, LOGIN_ATTEMPTS, LOGIN_WINDOW_SECONDS)) {
    return { error: "Too many attempts. Please wait 15 minutes and try again." };
  }

  if (!secret || !password || password !== secret) {
    return { error: "Invalid password" };
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, await createSessionToken(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  redirect(safeNext(formData.get("next") as string | null));
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  redirect("/dashboard/login");
}
