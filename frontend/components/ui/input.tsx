import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** shadcn's Input, restyled for this app. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn(
        "h-[2.5em] min-w-0 rounded-[0.62em] border-[1.5px] border-faint bg-page px-[0.75em] leading-none text-body outline-none transition-colors hover:border-body focus-visible:border-body disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}
