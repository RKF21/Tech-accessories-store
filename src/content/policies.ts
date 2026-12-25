/**
 * Customer-facing policy text. The store owner must review and edit this file
 * before real sales, then set POLICIES_REVIEWED to true (the admin dashboard
 * warns until then).
 *
 * Until the owner decides, each page states only what is true of this
 * application and says plainly what has not been published. Nothing here
 * promises a delivery time, refund period or warranty.
 */
export const POLICIES_REVIEWED = false;

export type PolicySection = { heading: string; paragraphs: string[] };
export type Policy = {
  slug: PolicySlug;
  title: string;
  summary: string;
  sections: PolicySection[];
};

export const POLICY_SLUGS = [
  "shipping",
  "returns",
  "privacy",
  "terms",
  "contact",
] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];

export const POLICIES: Record<PolicySlug, Policy> = {
  shipping: {
    slug: "shipping",
    title: "Shipping & delivery",
    summary: "How delivery options, fees and payment on delivery work.",
    sections: [
      {
        heading: "Delivery options and fees",
        paragraphs: [
          "The delivery options available to you and their fees are shown at checkout, and the total you pay includes the delivery fee you chose. You always see the final total before you place an order.",
        ],
      },
      {
        heading: "Paying on delivery",
        paragraphs: [
          "Where available, you can choose cash on delivery and pay in cash when your order arrives. A cash-on-delivery order is confirmed when you place it and is recorded as paid when it is delivered.",
        ],
      },
      {
        heading: "Delivery areas and times",
        paragraphs: [
          "Estimated delivery times and the areas we deliver to have not been published yet. Please contact us before ordering if you need to know whether and when we can deliver to you.",
        ],
      },
    ],
  },
  returns: {
    slug: "returns",
    title: "Returns & refunds",
    summary: "What to do if something is wrong with your order.",
    sections: [
      {
        heading: "Returns, refunds and warranty",
        paragraphs: [
          "Our return, refund and warranty terms have not been published yet. If you have a question about an order, or something arrives damaged or incorrect, please contact us as soon as possible and include your order number.",
        ],
      },
      {
        heading: "Cancelling an order",
        paragraphs: [
          "An order can be cancelled by the store before it is shipped. If you need to cancel, contact us with your order number. Stock reserved for a cancelled order is released.",
        ],
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Privacy",
    summary: "What personal information this store collects and why.",
    sections: [
      {
        heading: "What we collect",
        paragraphs: [
          "Account details: your name, email address and an encrypted (hashed) password.",
          "Order details: the items you buy, your delivery name, phone number and address, the delivery and payment option you chose, and the status of your order.",
          "Saved addresses, if you choose to save them to your account.",
        ],
      },
      {
        heading: "Why we use it",
        paragraphs: [
          "We use this information to create and secure your account, to take, deliver and support your orders, and to send you emails about your account and orders (such as email verification, password reset and order updates).",
          "We do not sell your personal information.",
        ],
      },
      {
        heading: "Cookies and local storage",
        paragraphs: [
          "We use one essential cookie to keep you signed in, and your browser's local storage to remember the contents of your cart while you are not signed in. We do not use advertising or tracking cookies.",
        ],
      },
      {
        heading: "Who handles your data for us",
        paragraphs: [
          "Our database is hosted with Supabase, transactional emails are sent through Resend, and the website is served by our hosting provider. They process data on our behalf to run the store.",
        ],
      },
      {
        heading: "Your choices",
        paragraphs: [
          "You can view your orders and saved addresses when signed in. To ask for a correction or for your account to be deleted, contact us. Order records may need to be kept for accounting and legal reasons.",
        ],
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "Terms of sale",
    summary: "The basic terms that apply when you buy from this store.",
    sections: [
      {
        heading: "Orders",
        paragraphs: [
          "When you place an order we reserve the stock for you. Prices are in Bangladeshi taka (BDT). The price you see at checkout is the price you pay; if a price changes while you shop, the updated price is shown before you confirm.",
          "We may cancel an order, for example if an item turns out to be unavailable. If we do, the reserved stock is released and you will be told.",
        ],
      },
      {
        heading: "Your account",
        paragraphs: [
          "Keep your password private. You are responsible for activity on your account.",
        ],
      },
      {
        heading: "Full terms",
        paragraphs: [
          "The complete legal terms of sale, including warranty and liability, have not been published yet. Please contact us if you need them before ordering.",
        ],
      },
    ],
  },
  contact: {
    slug: "contact",
    title: "Contact",
    summary: "How to reach the store.",
    sections: [],
  },
};
