import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageSurface } from "@/components/PageSurface";
import { CartView } from "@/features/cart/CartView";
import "@/features/cart/order-summary.css";

export const metadata: Metadata = {
  title: "Your cart — Vizha Invites",
  description: "Review your personalized invitations and order details.",
  robots: { index: false, follow: false },
};

export default async function Page() {
  // A visitor without any session cookie cannot have a saved cart. Render the
  // sign-in state immediately so a tall skeleton never collapses (layout shift).
  // An existing cookie is only a hint; the client still verifies the session.
  const signedOut = !(await cookies())
    .getAll()
    .some((cookie) => /\.session_token$/.test(cookie.name));
  return (
    <PageSurface
      feature="cart"
      styles={[
        "/styles.css",
        "/assets/storefront.css",
        "/assets/premium.css",
        "/assets/cart.css",
      ]}
    >
      <CartView signedOut={signedOut} />
    </PageSurface>
  );
}
