import { createDocumentModel, escapeHTML } from "./studio-document-model.js";
import { draftKey, readDraftSnapshot, saveDraft } from "./studio-drafts.js";
import {
  isImportedTemplate,
  importedDocument,
} from "../../personalization/imported-template.js";
export { clearDraftRecovery } from "./studio-drafts.js";
export default function initialize(scope, services) {
  const model = createDocumentModel();
  const { validate, markup } = model;
  function template(p, language, text, pageIndex = 0) {
    if (isImportedTemplate(p)) {
      const doc = validate(importedDocument(text, p));
      const page = [doc, ...doc.pages][pageIndex] || doc;
      return markup(page).replace(
        'class="studio-card',
        'class="live-invitation imported-invitation studio-card',
      );
    }
    const type = text.typography;
    const typeStyle = `--name-family:'${type.family}';--support-family:'${type.supporting}';--title-family:'${type.titleFamily}';--name-size:${type.names}cqw;--name-weight:${type.weight};--name-leading:${type.leading};--heading-size:${type.heading}cqw;--body-size:${type.body}cqw;--date-size:${type.date}cqw;--age-size:${type.age}cqw;--wording-gap:${type.gap}cqw;--main-gap:${type.mainGap}cqw`;
    const people = `<div class="invitation-names">${text.people.map((name) => `<span>${escapeHTML(name)}</span>`).join('<span class="invitation-ampersand" aria-hidden="true">&amp;</span>')}</div>`;
    const divider =
      '<span class="invitation-divider" aria-hidden="true">✦</span>';
    const detailIcons = {
      date: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-12 4h2m4 0h2m-8 3h2"/>',
      time: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
      place:
        '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    };
    const details = `<dl class="invitation-event-details">${["date", "time", "place"].map((key) => `<div><dt><svg viewBox="0 0 24 24" aria-hidden="true">${detailIcons[key]}</svg><span>${escapeHTML(text.detailLabels[key])}</span></dt><dd>${escapeHTML(text[key])}</dd></div>`).join("")}</dl>`;
    const wording = `<div class="invitation-intro"><p class="invitation-kicker">${escapeHTML(text.kicker)}</p><p class="invitation-heading">${escapeHTML(text.heading)}</p></div><div class="invitation-main">${divider}${text.age ? `<span class="invitation-age" aria-hidden="true">${escapeHTML(text.age)}</span>` : ""}${people}${divider}</div>${details}<p class="invitation-closing">${escapeHTML(text.closing)}</p>`;
    return `<div class="live-invitation${text.dark ? " live-invitation-dark" : ""}${text.age ? " birthday-invitation" : ""}" data-design="${p.id}" data-collection="${escapeHTML(p.collection || "")}" data-type-theme="${text.theme}" data-lettering="${type.treatment}" data-details="${type.details}" data-names="${type.arrangement}" lang="${language}" style="--writing-top:${text.top}%;--writing-height:${text.height}%;--writing-left:${text.left}%;--writing-width:${text.width}%;${typeStyle}"><img class="invitation-background" src="${escapeHTML(text.background)}" alt="" width="900" height="1350"><div class="invitation-wording">${wording}</div><span class="invitation-watermark" aria-hidden="true"></span><span class="invitation-signature" lang="en">VIZHA INVITES</span><span class="invitation-art-error" role="status" hidden>Artwork could not load. Your invitation wording is shown below.</span></div>`;
  }
  services.VizhaStudio = {
    ...model,
    template,
    key: draftKey,
    read: (id, language) => readDraftSnapshot(id, language, validate).document,
    save: saveDraft,
  };
}
