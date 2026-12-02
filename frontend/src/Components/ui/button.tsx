import type { ComponentProps } from "react"
import { cn } from "cn"

const variants = {
  default: "bg-irent-accent text-white hover:bg-irent-accent-dark",
  outline: "border border-irent-border bg-irent-surface text-irent-primary hover:bg-irent-background",
  secondary: "bg-irent-accent-soft text-irent-primary hover:bg-irent-background",
  ghost: "text-irent-primary hover:bg-irent-background",
  destructive: "bg-irent-danger text-white hover:opacity-90",
}

const sizes = {
  default: "h-10 px-4",
  sm: "h-8 px-3",
  lg: "h-11 px-5",
  icon: "size-10",
}

interface ButtonProps extends ComponentProps<"button"> {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
}

// The normal browser <button>, with the iRent look. It does not submit a form unless type="submit" is given.
function Button({
  className,
  variant = "default",
  size = "default",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-irent-accent disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  )
}

export { Button }
