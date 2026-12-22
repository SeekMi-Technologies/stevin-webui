import { ArrowRight } from "lucide-react"
import { toast as sonner, type ExternalToast } from "sonner"
import type { ReactNode } from "react"

import { cn, ICON_LINK } from "@/lib/utils"

type ToastMessage = ReactNode | (() => ReactNode)
type ToastOptions = Omit<ExternalToast, "action" | "cancel"> & {
  link?: { label: string; onClick: () => void }
}
type PromiseOptions<T> = Omit<NonNullable<Parameters<typeof sonner.promise<T>>[1]>, "action" | "cancel">

const tooltipText = (value: string) => <span title={value}>{value}</span>

const withTooltip = (value: ReactNode | (() => ReactNode) | undefined) =>
  typeof value === "string" ? tooltipText(value) : value

const createToast = (
  method: (message: ToastMessage, options?: ExternalToast) => string | number,
  defaultDuration?: number,
) => (message: ToastMessage, options?: ToastOptions) => {
  const { link, ...sonnerOptions } = options ?? {}
  let id = sonnerOptions.id
  const description = link ? (() => {
    const desc = typeof sonnerOptions.description === "function"
      ? sonnerOptions.description()
      : sonnerOptions.description

    return (
      <span className="flex min-w-0 items-start gap-2">
        <span className="line-clamp-2 min-w-0" title={typeof desc === "string" ? desc : undefined}>{desc}</span>
        <button
          type="button"
          className={cn(ICON_LINK, "shrink-0 text-xs rounded-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border")}
          onClick={() => { link.onClick(); if (id !== undefined) sonner.dismiss(id) }}
        >
          {link.label}<ArrowRight aria-hidden />
        </button>
      </span>
    )
  })() : withTooltip(sonnerOptions.description)

  id = method(withTooltip(message), {
    ...sonnerOptions,
    duration: sonnerOptions.duration ?? defaultDuration,
    description,
  })
  return id
}

const createPromiseToast = <T,>(promise: Promise<T> | (() => Promise<T>), options?: PromiseOptions<T>) => {
  if (!options) return sonner.promise(promise)

  return sonner.promise(promise, {
    ...options,
    loading: typeof options.loading === "string" ? tooltipText(options.loading) : options.loading,
    success: typeof options.success === "string" ? tooltipText(options.success) : options.success,
    error: typeof options.error === "string" ? tooltipText(options.error) : options.error,
    description: typeof options.description === "string" ? tooltipText(options.description) : options.description,
  })
}

export const toast = Object.assign(createToast(sonner), {
  success: createToast(sonner.success),
  error: createToast(sonner.error, 8000),
  warning: createToast(sonner.warning, 8000),
  info: createToast(sonner.info),
  loading: createToast(sonner.loading),
  promise: createPromiseToast,
  dismiss: sonner.dismiss,
})
