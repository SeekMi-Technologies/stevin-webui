export { cn } from "cn"

export const TAP_TARGET = "relative max-sm:after:absolute max-sm:after:top-1/2 max-sm:after:left-1/2 max-sm:after:-translate-x-1/2 max-sm:after:-translate-y-1/2 max-sm:after:h-[max(100%,2.5rem)] max-sm:after:w-[max(100%,2.5rem)] max-sm:after:content-['']"

// Text that goes somewhere: the info blue, underlined.
export const TEXT_LINK = "text-info underline decoration-info/35 underline-offset-4 hover:decoration-info"
// The same with an arrow beside it: one line, the arrow at the text's size.
export const ICON_LINK = `inline-flex w-fit items-center gap-0.5 text-sm [&_svg]:size-3.5 [&_svg]:shrink-0 ${TEXT_LINK}`
export const WRAP_LINK = `inline text-sm [overflow-wrap:anywhere] [&_svg]:ml-0.5 [&_svg]:inline-block [&_svg]:size-3.5 [&_svg]:align-[-0.125em] ${TEXT_LINK}`
export const MUTED_LINK = "text-muted-foreground underline decoration-border underline-offset-4 hover:decoration-muted-foreground"

// The product was once named Ola; core's older settings and catalogs may still say so.
export const brand = (s: string) => s.replace(/\bOla\b/g, "Stevin")
