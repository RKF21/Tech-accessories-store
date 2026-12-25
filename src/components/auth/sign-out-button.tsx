"use client";

import { useRef, useState } from "react";

import { authClient } from "@/lib/auth-client";

export default function SignOutButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const signingOutRef = useRef(false);

  async function handleSignOut() {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setLoading(true);
    setError("");

    try {
      const result = await authClient.signOut();

      if (result.error) {
        setError(
          result.error.message ||
            "Sign out failed. Please refresh the page and try again.",
        );
        signingOutRef.current = false;
        setLoading(false);
        return;
      }

      // Clear account-specific cart UI immediately. The provider restores
      // only the local guest cart and does not query a potentially stale session.
      window.location.replace("/");
    } catch {
      setError("Sign out failed. Check your connection and try again.");
      signingOutRef.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-2">
      <button
        className="button button-secondary"
        type="button"
        disabled={loading}
        onClick={() => void handleSignOut()}
      >
        {loading ? "Signing out…" : "Sign out"}
      </button>

      {error && (
        <p className="text-sm leading-5 text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
