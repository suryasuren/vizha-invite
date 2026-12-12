"use client";

import {
  saveSiteLanguage,
  siteLanguageNames,
  siteLanguages,
  type SiteLanguage,
} from "@/lib/site-language";

export function SiteLanguageSwitcher({
  language,
  label,
}: {
  language: SiteLanguage;
  label: string;
}) {
  return (
    <label className="vz-site-language" title={label}>
      <span className="vz-sr-only">{label}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
      </svg>
      <select
        value={language}
        onChange={(event) => {
          saveSiteLanguage(event.target.value as SiteLanguage);
          // A full reload re-renders the server-rendered text and the
          // script-rendered featured rail together, with nothing stale.
          location.reload();
        }}
      >
        {siteLanguages.map((code) => (
          <option key={code} value={code} lang={code}>
            {siteLanguageNames[code]}
          </option>
        ))}
      </select>
    </label>
  );
}
