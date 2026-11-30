"use client";

import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** shadcn's Checkbox, restyled for this app. */
export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "flex size-[1.15em] shrink-0 cursor-pointer items-center justify-center rounded-[0.3em] border-[1.5px] border-faint bg-page outline-none transition-colors hover:border-body focus-visible:ring-2 focus-visible:ring-faint disabled:pointer-events-none disabled:opacity-40 data-[state=checked]:border-body data-[state=checked]:bg-body data-[state=checked]:text-page",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2.5 6.5 5 9l4.5-6" />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
