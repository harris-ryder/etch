"use client";

import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** shadcn's ToggleGroup, restyled for this app: one outlined bar, the chosen item filled. */
export function ToggleGroup({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn("flex h-[2.5em] overflow-hidden rounded-[0.62em] border-[1.5px] border-faint bg-page", className)}
      {...props}
    />
  );
}

export function ToggleGroupItem({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "flex flex-1 cursor-pointer items-center justify-center whitespace-nowrap border-l-[1.5px] border-faint px-[0.6em] leading-none text-muted outline-none transition-colors first:border-l-0 hover:text-body focus-visible:bg-line data-[state=on]:bg-body data-[state=on]:text-page",
        className,
      )}
      {...props}
    />
  );
}
