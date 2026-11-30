import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn's Button, restyled for this app: the toggle's 1.5px outline and
 * corner radius, the app's four greys, and one height for every control.
 */
export const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[0.62em] border-[1.5px] leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-faint disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        default: "border-body bg-body text-page",
        outline: "border-faint bg-page text-body hover:border-body",
        ghost: "border-transparent text-muted hover:text-body",
      },
      size: {
        default: "h-[2.5em] px-[0.95em]",
        icon: "size-[2.9em] text-[1.15em]",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" type={asChild ? undefined : "button"} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
