import type { Metadata } from "next";

import PolicyView from "@/components/store/policy-view";
import { POLICIES } from "@/content/policies";

export const metadata: Metadata = {
  title: POLICIES.contact.title,
  description: POLICIES.contact.summary,
};

export default function Page() {
  return <PolicyView slug="contact" />;
}
