import type { Metadata } from "next";

import PolicyView from "@/components/store/policy-view";
import { POLICIES } from "@/content/policies";

export const metadata: Metadata = {
  title: POLICIES.shipping.title,
  description: POLICIES.shipping.summary,
};

export default function Page() {
  return <PolicyView slug="shipping" />;
}
