import type { Metadata } from "next";

import PolicyView from "@/components/store/policy-view";
import { POLICIES } from "@/content/policies";

export const metadata: Metadata = {
  title: POLICIES.privacy.title,
  description: POLICIES.privacy.summary,
};

export default function Page() {
  return <PolicyView slug="privacy" />;
}
