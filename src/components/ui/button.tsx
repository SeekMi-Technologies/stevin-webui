import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-info-border focus-visible:ring-0 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:active:translate-y-0 relative max-sm:after:absolute max-sm:after:top-1/2 max-sm:after:left-1/2 max-sm:after:-translate-x-1/2 max-sm:after:-translate-y-1/2 max-sm:after:h-[max(100%,2.5rem)] max-sm:after:w-[max(100%,2.5rem)] max-sm:after:content-[''] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 aria-disabled:bg-muted aria-disabled:text-muted-foreground aria-disabled:opacity-100 aria-disabled:hover:bg-muted aria-disabled:hover:text-muted-foreground",
        outline:
          "border-border bg-background hover:bg-foreground/[0.06] hover:text-foreground aria-disabled:hover:bg-background aria-disabled:hover:text-foreground aria-expanded:bg-foreground/[0.08] aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 dark:aria-disabled:hover:bg-input/30",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-foreground/12 hover:text-foreground aria-disabled:hover:bg-secondary aria-disabled:hover:text-secondary-foreground aria-expanded:bg-foreground/12 aria-expanded:text-foreground",
        ghost:
          "hover:bg-foreground/[0.08] hover:text-foreground aria-disabled:hover:bg-transparent aria-disabled:hover:text-foreground aria-expanded:bg-foreground/[0.08] aria-expanded:text-foreground dark:hover:bg-foreground/10 dark:aria-disabled:hover:bg-transparent",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 aria-disabled:hover:bg-destructive/10 aria-disabled:hover:text-destructive dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:aria-disabled:hover:bg-destructive/20",
        link: "text-info underline decoration-current/35 underline-offset-4 hover:decoration-current aria-disabled:hover:decoration-current/35",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
