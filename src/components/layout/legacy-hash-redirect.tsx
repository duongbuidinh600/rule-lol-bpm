"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { resolveLegacyHash } from "@/lib/domain/legacy-hash";

/**
 * Client-side detector mounted on `/` to redirect legacy hash URLs
 * (#bang-xep-hang, #lich-su, #lich-su/<date>, #chia-team, #nguoi-choi,
 * #phan-tich/<date>, #phan-tich/<date>/<id>) to their clean App Router paths.
 */
export function LegacyHashRedirect() {
  const router = useRouter();

  React.useEffect(() => {
    const redirectIfNeeded = () => {
      const hash = window.location.hash;
      const target = resolveLegacyHash(hash);
      if (!target) return;
      if (target === "/") {
        window.history.replaceState(null, "", "/");
        return;
      }
      router.replace(target);
    };

    redirectIfNeeded();
    window.addEventListener("hashchange", redirectIfNeeded);
    return () => window.removeEventListener("hashchange", redirectIfNeeded);
  }, [router]);

  return null;
}
