export { cn } from "cn"

// Text that goes somewhere: the info blue, underlined.
export const TEXT_LINK = "text-info underline decoration-info/35 underline-offset-4 hover:decoration-info"

// The product was once named Ola; core's older settings and catalogs may still say so.
export const brand = (s: string) => s.replace(/\bOla\b/g, "Stevin")
