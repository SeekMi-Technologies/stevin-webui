import { useTheme } from "@/components/theme-provider"
import { Toaster as Sonner, type ToasterProps } from "sonner"

import { Spinner } from "@/components/ui/spinner"

const Toaster = ({ closeButton = true, ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      closeButton={closeButton}
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="10" fill="var(--toast-success)" />
            <path d="M6 10.2l2.6 2.6L14 7.4" fill="none" stroke="var(--popover)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ),
        info: (
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="10" fill="var(--info)" />
            <path d="M10 9v5" stroke="var(--popover)" strokeWidth="2" strokeLinecap="round" />
            <circle cx="10" cy="6.3" r="1.1" fill="var(--popover)" />
          </svg>
        ),
        warning: (
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <path d="M8.27 2.5a2 2 0 0 1 3.46 0l7 12.1A2 2 0 0 1 17 17.6H3a2 2 0 0 1-1.73-3L8.27 2.5z" fill="var(--toast-warning)" />
            <path d="M10 7v4" stroke="var(--popover)" strokeWidth="2" strokeLinecap="round" />
            <circle cx="10" cy="14" r="1.1" fill="var(--popover)" />
          </svg>
        ),
        error: (
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="10" fill="var(--toast-error)" />
            <path d="M7 7l6 6M13 7l-6 6" stroke="var(--popover)" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ),
        loading: (
          <Spinner />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
