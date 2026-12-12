import { cookies } from "next/headers";
import {
  SITE_LANGUAGE_COOKIE,
  parseSiteLanguage,
  siteMessages,
} from "@/lib/site-language";

/** The visitor's website language and its messages, from the cookie. */
export async function requestSiteLanguage() {
  const language = parseSiteLanguage(
    (await cookies()).get(SITE_LANGUAGE_COOKIE)?.value,
  );
  return { language, t: siteMessages(language) };
}
