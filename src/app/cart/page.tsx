import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { CartView } from "@/features/cart/CartView";
import "@/features/cart/order-summary.css";

export const metadata: Metadata = {
  title: "Your cart — Vizha Invites",
  description: "Review your personalized invitations and order details.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <PageSurface
      feature="cart"
      styles={[
        "/assets/fonts.css",
        "/styles.css",
        "/assets/storefront.css",
        "/assets/premium.css",
        "/assets/cart.css",
      ]}
    >
      <CartView />
    </PageSurface>
  );
}
