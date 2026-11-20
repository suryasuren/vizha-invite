import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/authorization";
import { BackendError } from "@/server/environment";
import { PageSurface } from "@/components/PageSurface";
import { LoginView } from "@/features/login/LoginView";
import { loginDestination } from "@/lib/login-destination.js";
export const metadata: Metadata = {
  title: "Log in or sign up — Vizha Invites",
  description:
    "Welcome to Vizha Invites. Invitations for your people, your traditions, and your beautiful beginnings.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  let account;
  try {
    account = await requireUser(await headers());
  } catch (error) {
    if (!(error instanceof BackendError && error.status === 401)) throw error;
  }
  // Verified users with unfinished profiles still need the onboarding form.
  if (account?.profile) {
    const { next } = await searchParams;
    redirect(loginDestination(next, "/account/"));
  }
  return (
    <PageSurface
      feature="login"
      styles={[
        "/assets/fonts.css",
        "/assets/storefront.css",
        "/login/login.css",
      ]}
    >
      <LoginView />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#fcf0ee" };
