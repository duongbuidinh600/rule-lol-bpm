"use client";

import * as React from "react";
import { RiotIcon } from "@/components/riot/riot-icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { RuneChoice, RunePage, RunePath } from "@/lib/domain/rune-page";
import { cn } from "@/lib/utils";
import { useHoverPopover } from "./use-hover-popover";

function RuneRow({ runes }: { runes: RuneChoice[] }) {
  return (
    <ul className="flex justify-between gap-1">
      {runes.map((rune) => (
        <li
          key={rune.id}
          title={rune.selected ? `${rune.name} · Đã chọn` : rune.name}
          className="flex flex-1 justify-center"
        >
          <RiotIcon
            name={rune.name}
            src={rune.src}
            size={30}
            className={cn(
              "rounded-full bg-black/40",
              rune.selected ? "border-2 border-esports-gold" : "opacity-30 grayscale",
            )}
          />
          <span className="sr-only">
            {rune.name}
            {rune.selected && " · Đã chọn"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RunePathColumn({ label, path }: { label: string; path: RunePath }) {
  return (
    <section className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs text-esports-muted">
        <RiotIcon name={path.name} src={path.src} size={22} className="border-0 bg-transparent" />
        <span>
          {label}
          <strong className="block text-esports-text">{path.name}</strong>
        </span>
      </h4>
      {path.rows.map((row, index) => (
        <RuneRow key={index} runes={row} />
      ))}
    </section>
  );
}

function RunePageView({ page, player }: { page: RunePage; player: string }) {
  return (
    <div className="space-y-3">
      <h3 className="flex items-baseline justify-between gap-2 border-b border-esports-border pb-2">
        <span className="text-sm font-bold">Bảng ngọc</span>
        <span className="truncate text-xs text-esports-muted">{player}</span>
      </h3>
      <div className="grid grid-cols-2 gap-4">
        {page.primary && <RunePathColumn label="Nhánh chính" path={page.primary} />}
        {page.secondary && <RunePathColumn label="Nhánh phụ" path={page.secondary} />}
      </div>
      {page.shards.length > 0 && (
        <section className="space-y-2 border-t border-esports-border pt-2">
          <h4 className="text-xs font-semibold text-esports-muted">Mảnh chỉ số</h4>
          <div className="grid grid-cols-3 gap-3">
            {page.shards.map((slot) => (
              <div key={slot.label} className="space-y-1">
                <span className="block text-center text-[0.625rem] text-esports-muted">
                  {slot.label}
                </span>
                <RuneRow runes={slot.options} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * The keystone rune. Hovering (not on touch), focusing, or clicking it opens the rune page;
 * Escape, a click outside, or moving on closes it.
 */
export function RunePopover({
  player,
  keystone,
  page,
}: {
  player: string;
  keystone: { name: string; src?: string };
  page: RunePage;
}) {
  const { open, setOpen, hoverProps } = useHoverPopover();
  const contentRef = React.useRef<HTMLDivElement>(null);
  const show = () => setOpen(true);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Xem bảng ngọc của ${player}`}
          className="cursor-pointer rounded-full"
          // Opens only: toggling would close what focus or hover has just opened.
          onClick={(event) => {
            event.preventDefault();
            show();
          }}
          onFocus={show}
          onBlur={(event) => {
            const next = event.relatedTarget;
            if (next && !contentRef.current?.contains(next)) setOpen(false);
          }}
          {...hoverProps}
        >
          <RiotIcon
            name={keystone.name}
            src={keystone.src}
            size={32}
            className="rounded-full border-esports-gold/50 bg-black/40"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        aria-label={`Bảng ngọc của ${player}`}
        side="bottom"
        align="start"
        collisionPadding={8}
        className="max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-1rem))] overflow-y-auto"
        // Focus stays on the keystone, so that hover and Escape never move it around.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        {...hoverProps}
      >
        <RunePageView page={page} player={player} />
      </PopoverContent>
    </Popover>
  );
}
