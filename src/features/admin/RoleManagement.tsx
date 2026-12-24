"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { adminAPI, errorMessage } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { AdminIcon } from "./AdminIcon";
import { RowMenu } from "./RowMenu";
import {
  permissions,
  permissionKeys,
  type Member,
  type TemplateRights,
} from "./access";

type Editor =
  | { action: "invite" }
  | { action: "update"; member: Member }
  | { action: "revoke"; member: Member };
type Mutation =
  | { action: "invite"; email: string; rights: TemplateRights }
  | { action: "update"; email: string; version: string; rights: TemplateRights }
  | { action: "revoke" | "resend"; email: string; version: string };

const deliveryMessages = {
  none: "",
  sent: "Invitation sent.",
  unavailable:
    "We couldn’t confirm email delivery. You can resend the invitation from the member menu.",
  local: "No email sent. This sign-in page is only available on this device.",
  restricted:
    "No email sent. Verify a sending domain in Resend to enable member sign-in.",
};
type Result = { delivery: keyof typeof deliveryMessages };

function AccessDialog({
  editor,
  busy,
  error,
  notice,
  onClose,
  onSave,
}: {
  editor: Exclude<Editor, { action: "revoke" }>;
  busy: boolean;
  error: string;
  notice: string;
  onClose: () => void;
  onSave: (change: Mutation) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const member = "member" in editor ? editor.member : undefined;
  useEffect(() => {
    const node = dialog.current!;
    const previous = document.activeElement as HTMLElement;
    node.showModal();
    return () => {
      node.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="admin-dialog admin-access-dialog"
      aria-labelledby="access-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const rights = {
            upload: form.has("upload"),
            review: form.has("review"),
            publish: form.has("publish"),
          };
          onSave(
            member
              ? {
                  action: "update",
                  email: member.email,
                  version: member.version,
                  rights,
                }
              : {
                  action: "invite",
                  email: String(form.get("email")).trim(),
                  rights,
                },
          );
        }}
      >
        <header>
          <div>
            <h2 id="access-title">
              {member ? "Edit access" : "Invite member"}
            </h2>
            <p>
              {member
                ? member.email
                : "They’ll use this email to sign in with a one-time code."}
            </p>
          </div>
        </header>
        <div className="admin-dialog-body">
          {!member && (
            <label>
              Email address
              <input
                type="email"
                autoComplete="off"
                name="email"
                placeholder="name@example.com"
                required
                maxLength={254}
                disabled={busy}
              />
            </label>
          )}
          <fieldset disabled={busy}>
            <legend>E Invite Templates</legend>
            <p>
              Everyone can read the library. Select any additional permissions.
            </p>
            {permissionKeys.map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  name={key}
                  defaultChecked={member?.[key]}
                />
                <span>
                  {permissions[key].label}
                  <small>{permissions[key].description}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {!member && notice && <p className="admin-mail-note">{notice}</p>}
          {error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
        </div>
        <footer>
          <button
            type="button"
            className="admin-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="admin-primary"
            disabled={busy}
            aria-busy={busy}
          >
            {member
              ? "Save changes"
              : notice
                ? "Grant access"
                : "Send invitation"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

export function RoleManagement({
  owners,
  email,
  members,
  page,
  hasMore,
  local,
  staging,
  testSender,
}: {
  owners: string[];
  email: string;
  members: Member[];
  page: number;
  hasMore: boolean;
  local: boolean;
  staging: boolean;
  testSender: boolean;
}) {
  const router = useRouter();
  const [updating, startTransition] = useTransition();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const mailNote = testSender
    ? "The test sender can only email its owner. Verify a sending domain in Resend to let new members receive sign-in codes."
    : local
      ? "Access will be saved without sending an email. This sign-in page is only available on this device."
      : "";
  function open(next: Editor | null) {
    setMessage("");
    setError("");
    setEditor(next);
  }
  async function change(body: Mutation) {
    if (pending.current || updating) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { delivery } = await adminAPI<Result>(
        "/api/admin/roles/",
        "POST",
        body,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setEditor(null);
      const text =
        body.action === "revoke"
          ? "Access removed for"
          : body.action === "update"
            ? "Access updated for"
            : body.action === "invite"
              ? "Access granted to"
              : "Invitation for";
      setMessage(`${text} ${body.email}. ${deliveryMessages[delivery]}`);
      startTransition(() => {
        if (
          (body.action === "invite" && page !== 1) ||
          (body.action === "revoke" && page > 1 && members.length === 1)
        )
          router.replace("/admin/roles/");
        router.refresh();
      });
    } catch (e) {
      if (!controller.signal.aborted) setError(errorMessage(e));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const blocked = busy || updating;
  return (
    <main className="admin-canvas admin-roles">
      <header className="admin-page-header">
        <div>
          <h1>Role Management</h1>
          <p>Choose who can upload, review and publish e-invites.</p>
        </div>
        <button
          className="admin-primary"
          disabled={blocked}
          onClick={() => open({ action: "invite" })}
        >
          <AdminIcon name="plus" /> Invite member
        </button>
      </header>
      {message && (
        <p className="admin-workspace-notice" role="status">
          {message}
        </p>
      )}
      {!editor && error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      <section
        className="admin-team"
        aria-label="Team access"
        aria-busy={blocked}
      >
        <div className="admin-team-heading" aria-hidden="true">
          <span>Team member</span>
          <span>Template access</span>
        </div>
        {owners.map((owner) => (
          <div className="admin-team-row" key={owner}>
            <div className="admin-team-name">
              <span className="admin-avatar" aria-hidden="true">
                {owner[0].toUpperCase()}
              </span>
              <div>
                <strong>{owner}</strong>
                <small>
                  Owner{owner === email.toLowerCase() ? " · You" : ""}
                </small>
              </div>
            </div>
            <div className="admin-rights">
              <span>Full access</span>
            </div>
          </div>
        ))}
        {members.map((member) => (
          <div className="admin-team-row" key={member.email}>
            <div className="admin-team-name">
              <span className="admin-avatar" aria-hidden="true">
                {member.email[0].toUpperCase()}
              </span>
              <div>
                <strong>{member.email}</strong>
                <small>Member</small>
              </div>
            </div>
            <div className="admin-rights">
              <span>Read</span>
              {permissionKeys.map(
                (key) =>
                  member[key] && (
                    <span key={key}>{permissions[key].label}</span>
                  ),
              )}
            </div>
            <div className="admin-team-actions">
              <button
                className="admin-secondary"
                disabled={blocked}
                onClick={() => open({ action: "update", member })}
              >
                Edit access
              </button>
              <RowMenu
                label={`More actions for ${member.email}`}
                items={[
                  ...(!mailNote
                    ? [
                        {
                          label: "Resend invitation",
                          disabled: blocked,
                          onSelect: () =>
                            void change({
                              action: "resend",
                              email: member.email,
                              version: member.version,
                            }),
                        },
                      ]
                    : []),
                  {
                    label: "Remove access",
                    danger: true,
                    disabled: blocked,
                    onSelect: () => open({ action: "revoke", member }),
                  },
                ]}
              />
            </div>
          </div>
        ))}
        {members.length === 0 && page === 1 && (
          <div className="admin-team-empty">
            <h2>Only owners have access</h2>
            <p>
              Invite a team member with read-only access or choose specific
              permissions.
            </p>
          </div>
        )}
      </section>
      <p className="admin-library-note">
        Only owners can manage roles, download original PSDs, delete drafts or
        remove and restore listings.
      </p>
      {staging && (
        <p className="admin-library-note">
          {testSender
            ? mailNote
            : "Members can request a code on the admin sign-in page using their invited email."}
        </p>
      )}
      {(hasMore || page > 1) && (
        <nav className="admin-pagination" aria-label="Team pages">
          {page > 1 && (
            <Link
              className="admin-secondary"
              href={`/admin/roles/?page=${page - 1}`}
            >
              Previous
            </Link>
          )}
          <span>Page {page}</span>
          {hasMore && (
            <Link
              className="admin-secondary"
              href={`/admin/roles/?page=${page + 1}`}
            >
              Next
            </Link>
          )}
        </nav>
      )}
      {editor &&
        (editor.action === "revoke" ? (
          <ConfirmDialog
            title="Remove admin access?"
            message={`${editor.member.email} will lose access to this workspace. Their customer account will stay active.`}
            busy={busy}
            error={error}
            onConfirm={() =>
              void change({
                action: "revoke",
                email: editor.member.email,
                version: editor.member.version,
              })
            }
            confirmLabel="Remove access"
            busyLabel="Removing…"
            onClose={() => open(null)}
          />
        ) : (
          <AccessDialog
            editor={editor}
            busy={busy}
            error={error}
            notice={mailNote}
            onClose={() => open(null)}
            onSave={change}
          />
        ))}
    </main>
  );
}
