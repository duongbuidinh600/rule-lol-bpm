"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      theme="dark"
      position="bottom-right"
      // Stays clear of the bottom navigation on phones.
      mobileOffset={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
      toastOptions={{
        classNames: {
          toast:
            "bg-esports-panel text-esports-text border border-esports-border shadow-xl",
          description: "text-esports-muted",
        },
      }}
    />
  );
}
