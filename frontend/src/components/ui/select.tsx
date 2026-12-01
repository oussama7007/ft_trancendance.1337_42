import type { ComponentProps } from "react"
import { cn } from "cn"

// The normal browser <select>, with the iRent look. The options are passed as children.
function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "h-11 w-full rounded-xl border border-irent-border bg-irent-surface px-3 text-sm text-irent-text outline-none transition focus:border-irent-accent focus:ring-2 focus:ring-irent-accent-soft disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Select }
