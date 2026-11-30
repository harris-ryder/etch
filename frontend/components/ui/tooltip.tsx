"use client";

import { Tooltip as TooltipPrimitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** shadcn's Tooltip, restyled for this app: a small outlined note in the page's own type. */
export const TooltipProvider = TooltipPrimitive.Provider;

export function Tooltip({ label, children, className, ...props }: { label: ReactNode; children: ReactNode } & Omit<ComponentProps<typeof TooltipPrimitive.Content>, "children">) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          data-slot="tooltip"
          sideOffset={4}
          collisionPadding={12}
          className={cn("z-50 max-w-[17em] rounded-[0.62em] border-[1.5px] border-body bg-page px-[0.8em] py-[0.5em] text-[0.9em] leading-snug text-body", className)}
          {...props}
        >
          {label}
          {/* The pointer: a triangle with the note's own outline, laid over the edge so the two join. */}
          <TooltipPrimitive.Arrow asChild>
            <svg width="18" height="9" viewBox="0 0 18 9" className="-translate-y-[1.5px]" aria-hidden>
              <path d="M0 0H18L9 8Z" fill="var(--color-page)" />
              <path d="M1 0 9 8l8-8" fill="none" stroke="var(--color-body)" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          </TooltipPrimitive.Arrow>
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
