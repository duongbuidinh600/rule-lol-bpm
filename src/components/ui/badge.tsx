import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold tracking-tight transition-colors tabular-nums",
  {
    variants: {
      variant: {
        default:
          "border-esports-violet/40 bg-esports-violet/15 text-esports-violet",
        secondary:
          "border-esports-border bg-esports-surface text-esports-muted",
        outline: "border-esports-border text-esports-text",
        blue: "border-esports-blue/40 bg-esports-blue/15 text-esports-blue",
        red: "border-esports-red/40 bg-esports-red/15 text-esports-red",
        gain: "border-esports-gain/40 bg-esports-gain/15 text-esports-gain",
        loss: "border-esports-loss/40 bg-esports-loss/15 text-esports-loss",
        gold: "border-esports-gold/40 bg-esports-gold/15 text-esports-gold",
        gradeS:
          "border-grade-s-fg/30 bg-grade-s-bg text-grade-s-fg font-bold",
        gradeAPlus:
          "border-grade-aplus-fg/30 bg-grade-aplus-bg text-grade-aplus-fg font-bold",
        gradeA:
          "border-grade-a-fg/30 bg-grade-a-bg text-grade-a-fg font-bold",
        gradeB:
          "border-grade-b-fg/30 bg-grade-b-bg text-grade-b-fg font-bold",
        gradeC:
          "border-grade-c-fg/30 bg-grade-c-bg text-grade-c-fg font-bold",
        gradeD:
          "border-grade-d-fg/30 bg-grade-d-bg text-grade-d-fg font-bold",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export type BadgeVariant = VariantProps<typeof badgeVariants>["variant"];

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export function gradeToBadgeVariant(grade?: string | null): BadgeVariant {
  switch (grade) {
    case "S+":
    case "S":
      return "gradeS";
    case "A+":
      return "gradeAPlus";
    case "A":
      return "gradeA";
    case "B":
      return "gradeB";
    case "C":
      return "gradeC";
    case "D":
      return "gradeD";
    default:
      return "secondary";
  }
}

export { badgeVariants };
