import { ArrowUpRight } from "lucide-react"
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
  const id = link ? sonnerOptions.id ?? crypto.randomUUID() : sonnerOptions.id
  const description = link ? (() => {
    const desc = typeof sonnerOptions.description === "function"
      ? sonnerOptions.description()
      : sonnerOptions.description

    return (
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate" title={typeof desc === "string" ? desc : undefined}>{desc}</span>
        <button
          type="button"
          className={cn(ICON_LINK, "shrink-0 text-[13px] rounded-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border")}
          onClick={() => { link.onClick(); sonner.dismiss(id) }}
        >
          {link.label}<ArrowUpRight aria-hidden />
        </button>
      </span>
    )
  })() : withTooltip(sonnerOptions.description)

  return method(withTooltip(message), {
    ...sonnerOptions,
    id,
    duration: sonnerOptions.duration ?? defaultDuration,
    description,
  })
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
