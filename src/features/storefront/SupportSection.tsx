import Image from "next/image";
import qrcode from "../studio/vendor/qrcode-generator.cjs";
import "./support-section.css";

// This preview encodes plain text only. It cannot initiate a transaction.
const sample = qrcode(0, "M");
sample.addData("Vizha Invites | Sample QR only. No payment will be made.");
sample.make();
const sampleCode = sample.createDataURL(8, 32);

function SupportIcon() {
  return (
    <svg className="vz-support-art" viewBox="0 0 76 60" aria-hidden="true">
      <path
        fill="var(--gold)"
        d="M10 14q0 6-5 6 5 0 5 6 0-6 5-6-5 0-5-6Zm54 17q0 5-4 5 4 0 4 5 0-5 4-5-4 0-4-5Z"
      />
      <path stroke="var(--gold)" strokeLinecap="round" d="M21 11v39m-5 0h10" />
      <circle cx="21" cy="9" r="2.5" fill="var(--gold)" />
      <path fill="#e99249" d="M22 13c13-7 23 6 36-1v9c-13 7-23-6-36 1Z" />
      <path fill="#fff9f1" d="M22 22c13-7 23 6 36-1v10c-13 7-23-6-36 1Z" />
      <path fill="#488259" d="M22 32c13-7 23 6 36-1v9c-13 7-23-6-36 1Z" />
      <circle cx="40" cy="26.5" r="3.5" fill="none" stroke="#3c5284" />
      <circle cx="40" cy="26.5" r="1" fill="#3c5284" />
    </svg>
  );
}

export function SupportSection() {
  return (
    <section className="vz-support" aria-labelledby="support-title">
      <span className="vz-support-label">Support us</span>
      <h2 id="support-title">
        Support <span>Vizha Invites</span>
      </h2>
      <p className="vz-support-intro">
        Your support helps us create more invitations for South Indian
        celebrations in the languages your family speaks.
      </p>
      <div className="vz-support-cards">
        <article>
          <SupportIcon />
          <h3>Support via UPI</h3>
          <p>UPI contributions are coming soon.</p>
          <div className="vz-support-qr">
            <Image
              unoptimized
              src={sampleCode}
              width={123}
              height={123}
              alt="Sample QR code for Vizha Invites. Payments are disabled."
            />
          </div>
          <small>Sample QR · Preview only</small>
        </article>
      </div>
      <p className="vz-support-thanks">
        <svg aria-hidden="true">
          <use href="#i-heart" />
        </svg>
        Thank you for supporting Vizha Invites.
      </p>
    </section>
  );
}
