import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { LiveLink } from "@/components/LiveLink";
import Link from "next/link";

export function StudioView() {
  return (
    <>
      <a className="studio-skip" href="#stage">
        Skip to invitation canvas
      </a>
      <header className="studio-header">
        <LiveLink
          id="back-link"
          className="back-link"
          href="/e-invitations/"
          aria-label="Back to design"
        >
          ← <span>Back to design</span>
        </LiveLink>

        <Link
          className="studio-brand"
          href="/"
          aria-label="Vizha Invites Studio home"
        >
          {/* The space keeps "Invites STUDIO" separate in the accessible name;
              whitespace between flex items is not rendered. */}
          Vizha <span>Invites</span> <small>STUDIO</small>
        </Link>

        <div className="studio-title">
          <h1 id="design-title">Invitation studio</h1>
          <span id="save-status" role="status">
            Opening your invitation…
          </span>
        </div>

        <div className="history-actions">
          <button
            type="button"
            id="undo"
            aria-label="Undo"
            title="Undo (⌘ / Ctrl Z)"
            disabled={true}
          >
            ↶
          </button>
          <button
            type="button"
            id="redo"
            aria-label="Redo"
            title="Redo (⌘ / Ctrl Shift Z)"
            disabled={true}
          >
            ↷
          </button>
        </div>

        <button id="preview-button" type="button" disabled={true}>
          Preview <span aria-hidden="true">↗</span>
        </button>
        <button
          type="button"
          data-tool="add-to-cart"
          id="add-to-cart-button"
          className="primary"
          disabled
        >
          Add to cart
        </button>
        <button type="button" data-tool="help" className="studio-help-button">
          Help
        </button>
      </header>
      <main className="studio-workspace" id="workspace" aria-busy="true">
        <aside className="library-panel" aria-label="Design tools">
          <div className="studio-tabs" aria-label="Design tools">
            {[
              ["details", "Details"],
              ["layers", "Layers"],
              ["pages", "Pages"],
              ["insert", "Add"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-tab={id}
                aria-pressed={id === "details"}
                aria-controls={id === "insert" ? "add-tools" : `${id}-panel`}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            id="add-tools"
            className="studio-add-tools"
            role="group"
            aria-label="Add to invitation"
            hidden
          >
            {[
              ["text", "Text"],
              ["add", "Elements"],
              ["photos", "Photos"],
              ["qr", "QR code"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-tab={id}
                aria-pressed={id === "text"}
                aria-controls={`${id}-panel`}
              >
                {label}
              </button>
            ))}
          </div>
          <section id="details-panel">
            {/* Replaced by the editor's wording form once it loads. */}
            <LoadingSkeleton
              kind="fields"
              label="Loading your invitation wording…"
            />
          </section>
          <section id="pages-panel" hidden></section>
          <section id="colours-panel" hidden></section>

          <div id="layers-panel" hidden>
            <div className="panel-intro">
              <h2>Your invitation</h2>
              <p>Select a layer to make it yours.</p>
            </div>
            <div id="layer-list"></div>
            <div className="watermark-note">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="10" width={14} height={11} rx="2"></rect>
                <path d="M8 10V7a4 4 0 0 1 8 0v3"></path>
              </svg>
              <div>
                <strong>Vizha watermark</strong>
                <small>Fixed on every preview</small>
              </div>
            </div>
          </div>

          <div id="add-panel" hidden={true}>
            <div className="panel-intro">
              <h2>Elements</h2>
              <p>Add decorations and finishing touches.</p>
            </div>

            <h3>Finishing touches</h3>
            <div id="decoration-list" className="decoration-grid"></div>

            <h3>Paper colour</h3>
            <label className="colour-field">
              <input type="color" id="paper-colour" defaultValue="#fbf5e7" />
              <span>Canvas background</span>
            </label>
            <p className="muted">
              Visible where artwork doesn’t cover the canvas.
            </p>
          </div>

          <section id="text-panel" hidden={true}></section>

          <div id="photos-panel" hidden={true}>
            <div className="panel-intro">
              <h2>Photos, made personal</h2>
              <p>A favourite memory. A face they love.</p>
            </div>

            <button type="button" id="upload-photo" className="photo-drop">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="3" width={18} height={18} rx="2"></rect>
                <circle cx="8" cy="8" r="1.5"></circle>
                <path d="m3 17 6-6 4 4 3-3 5 5"></path>
              </svg>
              <strong>Upload your photo</strong>
              <span>Choose a file or drop it here</span>
              <small>PNG, JPG or WebP · up to 5 MB</small>
            </button>

            <input
              type="file"
              id="image-upload"
              accept="image/png,image/jpeg,image/webp"
              hidden={true}
            />

            <button type="button" id="cancel-photo-replace" hidden={true}>
              Cancel replacement
            </button>

            <p id="upload-status" className="muted" role="status">
              Your photos stay in this browser.
            </p>

            <div className="photo-library-heading">
              <h3>Your uploads</h3>
              <span id="upload-count">0 photos</span>
            </div>

            <div id="upload-gallery" className="upload-gallery"></div>

            <p className="muted">
              {
                "Select a photo to add it to the invitation. Removing it here won’t remove copies already on your canvas."
              }
            </p>
          </div>

          <div id="qr-panel" hidden={true}>
            <div className="panel-intro">
              <h2>One scan, closer</h2>
              <p>Help guests find the venue, RSVP or open something special.</p>
            </div>

            <form id="qr-form" noValidate={true}>
              <label className="tool-field" htmlFor="qr-kind">
                What should it open?
                <select id="qr-kind" name="kind">
                  <option value="link">Website / RSVP link</option>
                  <option value="venue">Venue / directions</option>
                  <option value="whatsapp">WhatsApp message</option>
                  <option value="upi">UPI payment</option>
                  <option value="text">Plain text</option>
                  <option value="phone">Phone call</option>
                  <option value="email">Email</option>
                  <option value="contact">Save contact</option>
                  <option value="calendar">Calendar event</option>
                </select>
              </label>

              <div id="qr-content-fields"></div>

              <details className="qr-style" open={true}>
                <summary>Make it match</summary>

                <label className="tool-field" htmlFor="qr-body">
                  Pattern
                  <select id="qr-body" name="body">
                    <option value="square">Classic squares</option>
                    <option value="rounded">Soft squares</option>
                    <option value="dots">Dots</option>
                    <option value="horizontal">Horizontal pills</option>
                  </select>
                </label>

                <div className="qr-style-pair">
                  <label className="tool-field" htmlFor="qr-frame">
                    Corner frame
                    <select id="qr-frame" name="frame">
                      <option value="square">Square</option>
                      <option value="rounded">Rounded</option>
                    </select>
                  </label>
                  <label className="tool-field" htmlFor="qr-ball">
                    Corner centre
                    <select id="qr-ball" name="ball">
                      <option value="square">Square</option>
                      <option value="rounded">Rounded</option>
                    </select>
                  </label>
                </div>

                <label className="colour-field tool-field" htmlFor="qr-colour">
                  <input
                    id="qr-colour"
                    name="color"
                    type="color"
                    defaultValue="#681f35"
                  />
                  <span>QR colour</span>
                </label>
              </details>

              <p
                id="qr-error"
                className="tool-error"
                role="alert"
                hidden={true}
              ></p>

              <div id="qr-preview" className="qr-preview" hidden={true}></div>

              <button type="submit" id="qr-generate" className="primary">
                Generate QR preview
              </button>

              <button type="button" id="qr-insert" hidden={true}>
                Add to invitation <span aria-hidden="true">+</span>
              </button>

              <button
                type="button"
                id="qr-new"
                className="qr-new"
                hidden={true}
              >
                Create another QR code
              </button>

              <p className="muted">
                {
                  "Includes a white border for scanning. Keep it clear of other elements and test it on your phone before sharing."
                }
              </p>
            </form>
          </div>

          <div className="library-bottom">
            <label htmlFor="studio-language">Invitation language</label>
            <select id="studio-language">
              <option value="ta">Tamil</option>
              <option value="te">Telugu</option>
              <option value="kn">Kannada</option>
              <option value="ml">Malayalam</option>
              <option value="hi">Hindi</option>
              <option value="en">English</option>
            </select>
            <small>Each language has its own saved design.</small>
          </div>
        </aside>

        <section className="canvas-panel" aria-label="Invitation workspace">
          <div className="canvas-toolbar">
            <span id="canvas-label">Your invitation</span>
            <div className="canvas-tools">
              <button type="button" data-tool="select-mode" aria-pressed="true">
                Select
              </button>
              <button type="button" data-tool="pan-mode" aria-pressed="false">
                Pan
              </button>
              <button type="button" data-tool="guides" aria-pressed="false">
                Guides
              </button>
            </div>
            <span id="canvas-hint">Select an element to edit</span>
          </div>

          <div id="stage" className="stage" tabIndex={-1}>
            <div
              className="studio-loading studio-initial-loading"
              role="status"
            >
              <LoadingSkeleton kind="card" label="Preparing your invitation…" />
            </div>
            <div id="canvas-wrap" />
          </div>

          <div
            id="page-strip"
            className="page-strip"
            aria-label="Invitation pages"
          />
          <footer className="canvas-footer">
            <span>Watermarked preview</span>
            <div className="zoom-controls">
              <button type="button" id="zoom-out" aria-label="Zoom out">
                −
              </button>
              <output id="zoom-value" aria-label="Canvas zoom">
                100%
              </output>
              <button type="button" id="zoom-in" aria-label="Zoom in">
                +
              </button>
              <button type="button" id="zoom-fit">
                Fit
              </button>
              <button
                type="button"
                data-tool="zoom-100"
                aria-label="View at 100 percent"
              >
                100%
              </button>
            </div>
          </footer>
        </section>

        <aside
          className="properties-panel"
          aria-label="Selected layer properties"
        >
          <div className="properties-heading">
            <h2>Properties</h2>
            <span id="selection-kind">Canvas</span>
          </div>
          <div id="properties">
            <p className="muted">
              {
                "Select any text or artwork on your invitation to start editing."
              }
            </p>
          </div>
        </aside>
      </main>
      <p
        id="studio-message"
        className="studio-message"
        role="status"
        hidden={true}
      ></p>
      <dialog id="studio-preview" aria-labelledby="preview-heading">
        <header>
          <div>
            <h2 id="preview-heading">Your invitation</h2>
            <p>Take a moment to check every detail.</p>
          </div>
          <button id="close-preview" aria-label="Close preview" type="button">
            ×
          </button>
        </header>
        <div id="preview-content"></div>
        <p className="preview-footnote">
          Saved in this browser · Preview includes the Vizha watermark
        </p>
      </dialog>
      <div id="seed-container" aria-hidden="true"></div>
    </>
  );
}
