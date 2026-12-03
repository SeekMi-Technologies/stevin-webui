import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 text-[11px] leading-none font-medium whitespace-nowrap transition-all focus-visible:border-info-border focus-visible:ring-0 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-text-secondary [a]:hover:bg-secondary/80",
        destructive:
          "bg-danger-soft/75 text-danger",
        outline:
          "border-border text-text-secondary [a]:hover:bg-muted",
        ghost:
          "[a]:hover:bg-muted [a]:hover:text-foreground dark:[a]:hover:bg-muted/50",
        link: "text-info underline-offset-4 hover:underline",
        success: "bg-success-soft/75 text-success",
        warning: "bg-warning-soft/75 text-warning",
        info: "bg-info-soft/55 text-info",
        running:
          "bg-violet-soft/75 text-violet before:size-1.5 before:animate-pulse before:rounded-full before:bg-current",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
