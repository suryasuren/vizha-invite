import type { ReactNode } from "react";
import { Announcement } from "./Announcement";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { IconLibrary } from "./IconLibrary";
import { ContentDialog } from "./ContentDialog";
import { MenuDialog } from "./MenuDialog";
import { Toast } from "./Toast";

export function SiteShell({
  active,
  showHeader = false,
  skipLabel = "Skip to main content",
  children,
}: {
  active: string;
  showHeader?: boolean;
  skipLabel?: string;
  children: ReactNode;
}) {
  return (
    <>
      <a className="skip-link" href="#main">
        {skipLabel}
      </a>
      <IconLibrary />
      {showHeader && (
        <>
          <Announcement video={active === "/video-invitations/"} />
          <SiteHeader active={active} />
        </>
      )}
      {children}
      <SiteFooter />
      <ContentDialog />
      <MenuDialog active={active} />
      <Toast />
    </>
  );
}
