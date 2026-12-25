import type { Metadata } from "next";

import PolicyView from "@/components/store/policy-view";
import { POLICIES } from "@/content/policies";

export const metadata: Metadata = {
  title: POLICIES.terms.title,
  description: POLICIES.terms.summary,
};

export default function Page() {
  return <PolicyView slug="terms" />;
}
