import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/authorization";
import { BackendError } from "@/server/environment";
import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import { AccountView } from "@/features/account/AccountView";
export const metadata: Metadata = {
  title: "Your profile — Vizha Invites",
  description:
    "Your Vizha Invites profile, purchase history, and saved invitation designs.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function Page() {
  let account;
  try {
    account = await requireUser(await headers(), true);
  } catch (error) {
    if (error instanceof BackendError && [401, 403].includes(error.status))
      redirect("/login/?next=/account/");
    throw error;
  }
  return (
    <PageSurface
      feature="account"
      styles={[
        "/styles.css",
        "/assets/storefront.css",
        "/assets/premium.css",
        "/account/account.css",
      ]}
    >
      <AccountView
        user={account.user}
        profile={account.profile}
        environment={account.config.environment}
      />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#FFE6DF" };
