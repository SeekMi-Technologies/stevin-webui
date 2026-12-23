import * as React from "react"
import { ArrowDownIcon } from "lucide-react"
import { ScrollArea as ScrollAreaPrimitive } from "radix-ui"

import { Button } from "@/components/ui/button"
import { ScrollBar } from "@/components/ui/scroll-area"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { cn } from "@/lib/utils"

type MessageScrollerContextValue = {
  viewportRef: React.RefObject<HTMLDivElement | null>
  contentRef: React.RefObject<HTMLDivElement | null>
  atBottom: boolean
  atBottomRef: React.MutableRefObject<boolean>
  updateAtBottom: (value: boolean) => void
}

const MessageScrollerContext =
  React.createContext<MessageScrollerContextValue | null>(null)

function useMessageScrollerContext() {
  const context = React.useContext(MessageScrollerContext)
  if (!context)
    throw new Error(
      "MessageScroller components must be inside MessageScrollerProvider"
    )
  return context
}

export function MessageScrollerProvider({
  children,
}: {
  children?: React.ReactNode
}) {
  const viewportRef = React.useRef<HTMLDivElement>(null)
  const contentRef = React.useRef<HTMLDivElement>(null)
  const atBottomRef = React.useRef(true)
  const [atBottom, setAtBottom] = React.useState(true)
  const updateAtBottom = React.useCallback((value: boolean) => {
    if (atBottomRef.current === value) return
    atBottomRef.current = value
    setAtBottom(value)
  }, [])

  React.useLayoutEffect(() => {
    const viewport = viewportRef.current
    const content = contentRef.current
    if (!viewport || !content) return

    const isAtBottom = () =>
      viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= 48

    viewport.scrollTop = viewport.scrollHeight
    updateAtBottom(true)

    // The first row of content, skipping controls that sit above it (a 加载更早 button marked
    // data-scroller-chrome): with them counted, a page prepended under the button would not
    // read as prepended and the reader would jump.
    const firstRow = () =>
      Array.from(content.children).find(
        (child) => !(child as HTMLElement).dataset.scrollerChrome
      ) ?? null
    let previousHeight = content.scrollHeight
    let previousFirstChild = firstRow()
    const observer = new ResizeObserver(() => {
      const height = content.scrollHeight
      const heightDelta = height - previousHeight
      const firstChild = firstRow()
      const prepended = firstChild !== previousFirstChild

      if (heightDelta > 0 && !atBottomRef.current && prepended) {
        viewport.scrollTop += heightDelta
      } else if (heightDelta > 0 && atBottomRef.current) {
        viewport.scrollTop = viewport.scrollHeight
      }

      previousHeight = content.scrollHeight
      previousFirstChild = firstChild
      updateAtBottom(isAtBottom())
    })
    observer.observe(content)

    return () => observer.disconnect()
  }, [updateAtBottom])

  const value = React.useMemo(
    () => ({ viewportRef, contentRef, atBottom, atBottomRef, updateAtBottom }),
    [atBottom, updateAtBottom]
  )

  return (
    <MessageScrollerContext.Provider value={value}>
      {children}
    </MessageScrollerContext.Provider>
  )
}

export function MessageScroller({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="message-scroller"
      className={cn(
        "group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden",
        className
      )}
      {...props}
    />
  )
}

export function MessageScrollerViewport({
  className,
  onScroll,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { viewportRef, updateAtBottom } = useMessageScrollerContext()

  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      type="scroll"
      className="relative size-full min-h-0 min-w-0"
    >
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        data-slot="message-scroller-viewport"
        className={cn(
          "size-full min-h-0 min-w-0 overscroll-contain outline-none [overflow-anchor:none] [&>div]:!block",
          className
        )}
        onScroll={(event) => {
          onScroll?.(event)
          const viewport = event.currentTarget
          updateAtBottom(
            viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <=
              48
          )
        }}
        {...props}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar className="z-20" />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

export function MessageScrollerContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { contentRef } = useMessageScrollerContext()

  return (
    <div
      ref={contentRef}
      data-slot="message-scroller-content"
      className={cn("flex h-max min-h-full flex-col gap-6", className)}
      {...props}
    />
  )
}

export function MessageScrollerItem({
  className,
  scrollAnchor = false,
  ...props
}: React.ComponentProps<"div"> & { scrollAnchor?: boolean }) {
  return (
    <div
      data-slot="message-scroller-item"
      data-scroll-anchor={scrollAnchor ? "true" : undefined}
      className={cn(
        "min-w-0 shrink-0 [contain-intrinsic-size:auto_10rem] [content-visibility:auto]",
        className
      )}
      {...props}
    />
  )
}

export function MessageScrollerButton({
  direction = "end",
  className,
  children,
  behavior = "smooth",
  variant = "secondary",
  size = "icon-sm",
  onClick,
  onMouseDown,
  ...props
}: React.ComponentProps<typeof Button> & {
  direction?: "start" | "end"
  behavior?: ScrollBehavior
}) {
  const { atBottom, viewportRef } = useMessageScrollerContext()
  const label = direction === "end" ? tr("跳到最新消息") : tr("回到顶部")

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          data-slot="message-scroller-button"
          data-direction={direction}
          data-variant={variant}
          data-size={size}
          data-active={!atBottom}
          aria-hidden={atBottom}
          aria-label={label}
          tabIndex={atBottom ? -1 : props.tabIndex}
          variant={variant}
          size={size}
          className={cn(
            "absolute inset-s-1/2 z-10 size-8 -translate-x-1/2 rounded-full border border-border bg-popover/85 text-popover-foreground shadow-sm backdrop-blur-md transition-[translate,scale,opacity,background-color] duration-200 hover:bg-popover hover:text-popover-foreground data-[active=false]:pointer-events-none data-[active=false]:scale-95 data-[active=false]:opacity-0 data-[active=false]:duration-300 data-[active=false]:ease-[cubic-bezier(0.7,0,0.84,0)] data-[active=true]:translate-y-0 data-[active=true]:scale-100 data-[active=true]:opacity-100 data-[active=true]:ease-[cubic-bezier(0.23,1,0.32,1)] data-[direction=end]:bottom-4 data-[direction=end]:data-[active=false]:translate-y-2 data-[direction=start]:top-4 data-[direction=start]:data-[active=false]:-translate-y-2 rtl:translate-x-1/2 data-[direction=start]:[&_svg]:rotate-180",
            className
          )}
          onMouseDown={(event) => {
            event.preventDefault()
            onMouseDown?.(event)
          }}
          onClick={(event) => {
            onClick?.(event)
            if (event.defaultPrevented) return
            const viewport = viewportRef.current
            if (!viewport) return
            viewport.scrollTo({
              top: direction === "end" ? viewport.scrollHeight : 0,
              behavior,
            })
          }}
          {...props}
        >
          {children ?? (
            <>
              <ArrowDownIcon className="size-4" />
              <span className="sr-only">{label}</span>
            </>
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
