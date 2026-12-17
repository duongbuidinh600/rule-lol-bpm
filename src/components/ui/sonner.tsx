"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      theme="dark"
      position="bottom-right"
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
