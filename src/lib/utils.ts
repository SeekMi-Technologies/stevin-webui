export { cn } from "cn"

// The product was once named Ola; core's older settings and catalogs may still say so.
export const brand = (s: string) => s.replace(/\bOla\b/g, "Stevin")
