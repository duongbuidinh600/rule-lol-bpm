import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A failed save. It takes the focus, which the disabled button that started the
 * save has lost, and so also scrolls into view.
 */
export function ErrorMessage({
  message,
  className,
}: {
  message: string | null;
  className?: string;
}) {
  const ref = React.useRef<HTMLParagraphElement>(null);

  React.useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);

  if (!message) return null;
  return (
    <p
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn("text-sm text-esports-red", className)}
    >
      {message}
    </p>
  );
}
