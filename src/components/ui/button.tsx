import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-esports-violet text-esports-bg hover:bg-esports-violet-strong font-semibold shadow-sm",
        secondary:
          "bg-esports-surface text-esports-text border border-esports-border hover:bg-esports-border/60",
        outline:
          "border border-esports-border bg-transparent text-esports-text hover:bg-esports-surface",
        ghost:
          "text-esports-muted hover:text-esports-text hover:bg-esports-surface",
        destructive:
          "bg-esports-red/15 text-esports-red border border-esports-red/40 hover:bg-esports-red/25",
        blue: "bg-esports-blue/15 text-esports-blue border border-esports-blue/40 hover:bg-esports-blue/25",
        red: "bg-esports-red/15 text-esports-red border border-esports-red/40 hover:bg-esports-red/25",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-lg px-5 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
