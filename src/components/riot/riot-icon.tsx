"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface RiotIconProps {
  /** Champion, item, spell, or rune name. Its initials replace a missing picture. */
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
  /** Set this when the name is not written next to the icon. */
  labelled?: boolean;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toLocaleUpperCase("vi");
}

/** Riot Data Dragon picture loaded straight from the CDN by the browser. */
export function RiotIcon({
  name,
  src,
  size = 32,
  className,
  labelled = false,
}: RiotIconProps) {
  const imageRef = React.useRef<HTMLImageElement>(null);
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);

  // A picture in server-rendered HTML can fail before React listens for `onError`.
  React.useEffect(() => {
    const image = imageRef.current;
    if (src && image?.complete && image.naturalWidth === 0) setFailedSrc(src);
  }, [src]);

  return (
    <span
      role={labelled ? "img" : undefined}
      aria-label={labelled ? name : undefined}
      aria-hidden={labelled ? undefined : true}
      title={labelled ? name : undefined}
      style={{ width: size, height: size }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-esports-border bg-esports-surface text-[0.625rem] font-semibold text-esports-muted",
        className,
      )}
    >
      {src && failedSrc !== src ? (
        <img
          ref={imageRef}
          src={src}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
