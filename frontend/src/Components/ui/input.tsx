import type { ComponentProps } from "react"
import { cn } from "cn"

// The normal browser <input>, with the iRent look.
function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-xl border border-irent-border bg-irent-surface px-3 text-sm text-irent-text outline-none transition placeholder:text-irent-muted focus:border-irent-accent focus:ring-2 focus:ring-irent-accent-soft disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Input }
