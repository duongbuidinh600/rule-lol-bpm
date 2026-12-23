"use client";

import * as React from "react";

/** Lets the pointer travel from the trigger to the popover without closing it. */
const HOVER_CLOSE_DELAY_MS = 160;

/** Open state for a popover that also follows a mouse or pen. Touch taps are left to clicks. */
export function useHoverPopover() {
  const [open, setOpen] = React.useState(false);
  const closeTimer = React.useRef<number | undefined>(undefined);

  const setNow = (next: boolean) => {
    window.clearTimeout(closeTimer.current);
    setOpen(next);
  };
  const closeSoon = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY_MS);
  };
  const unlessTouch = (action: () => void) => (event: React.PointerEvent) => {
    if (event.pointerType !== "touch") action();
  };

  React.useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  return {
    open,
    setOpen: setNow,
    hoverProps: {
      onPointerEnter: unlessTouch(() => setNow(true)),
      onPointerLeave: unlessTouch(closeSoon),
    },
  };
}
