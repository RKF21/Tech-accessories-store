import Link from "next/link";

import { POLICIES, type PolicySlug } from "@/content/policies";
import { getStoreContact } from "@/lib/store-contact";

/** Shared layout for the customer-facing policy pages. */
export default function PolicyView({ slug }: { slug: PolicySlug }) {
  const policy = POLICIES[slug];
  const contact = getStoreContact();
  const hasContact = Boolean(contact.email || contact.phone || contact.address);

  return (
    <main id="main-content" className="section-shell max-w-3xl py-16">
      <p className="eyebrow">NEXORA</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">{policy.title}</h1>
      <p className="mt-3 text-[var(--muted)]">{policy.summary}</p>

      <div className="mt-10 grid gap-8">
        {policy.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-xl font-semibold">{section.heading}</h2>
            <div className="mt-3 grid gap-3 leading-7 text-[var(--text)]">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}

        {slug === "contact" &&
          (hasContact ? (
            <dl className="grid gap-5 leading-7">
              {contact.email && (
                <div>
                  <dt className="font-semibold">Email</dt>
                  <dd>
                    <a
                      className="text-[var(--blue)] underline"
                      href={`mailto:${contact.email}`}
                    >
                      {contact.email}
                    </a>
                  </dd>
                </div>
              )}
              {contact.phone && (
                <div>
                  <dt className="font-semibold">Phone</dt>
                  <dd>
                    <a
                      className="text-[var(--blue)] underline"
                      href={`tel:${contact.phone}`}
                    >
                      {contact.phone}
                    </a>
                  </dd>
                </div>
              )}
              {contact.address && (
                <div>
                  <dt className="font-semibold">Address</dt>
                  <dd>{contact.address}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="leading-7">
              Contact details have not been published yet. Please check back soon.
            </p>
          ))}
      </div>

      <p className="mt-12 text-sm text-[var(--muted)]">
        <Link className="underline" href="/products">
          ← Back to products
        </Link>
      </p>
    </main>
  );
}
