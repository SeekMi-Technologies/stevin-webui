import * as React from "react"
import type { Components } from "react-markdown"
import { cn } from "cn"
import { ArrowUpRight, Check, Copy, WrapText } from "lucide-react"
import { tr } from "@/i18n"
import { toast } from "@/lib/toast"
import { TEXT_LINK } from "@/lib/utils"

// Markdown written by Stevin or kept in a skill, drawn in the app's own type. The text is not
// trusted: raw HTML is left as text (react-markdown's default), links open in a new tab, and an
// image becomes a link so that opening a task fetches nothing from elsewhere.
// Every link that leaves the page is the link blue with the arrow after it.
const arrow = <ArrowUpRight className="ml-0.5 inline size-3.5" />
// react-markdown hands each element its syntax node; that is not an attribute, so it stops here.
const el = <T extends keyof React.JSX.IntrinsicElements>(Tag: T, className: string) =>
  function Part({ node, ...props }: React.ComponentProps<T> & { node?: unknown }) {
    void node
    return React.createElement(Tag, { className, ...props })
  }

function extractText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(extractText).join("")
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children)
  }
  return ""
}

function extractCodeInfo(children: React.ReactNode): { language?: string; code: string } {
  const child = Array.isArray(children) ? children[0] : children
  if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(child)) {
    const match = typeof child.props.className === "string"
      ? /language-([^\s]+)/.exec(child.props.className)
      : null
    return {
      language: match?.[1],
      code: extractText(child.props.children).replace(/\n$/, ""),
    }
  }
  return { code: extractText(children).replace(/\n$/, "") }
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const [wrapped, setWrapped] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const { language, code } = React.useMemo(() => extractCodeInfo(children), [children])

  const handleCopy = () => {
    if (!code) return
    void navigator.clipboard?.writeText(code).then(
      () => {
        setCopied(true)
        toast.success(tr("已复制代码"))
        window.setTimeout(() => setCopied(false), 1600)
      },
      () => toast.error(tr("复制失败"))
    )
  }

  const wrapLabel = wrapped ? tr("取消换行") : tr("自动换行")
  const copyLabel = tr("复制代码")
  const actions = code ? (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={() => setWrapped((v) => !v)}
        aria-label={wrapLabel}
        aria-pressed={wrapped}
        title={wrapLabel}
        className={cn(
          "flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          wrapped && "bg-accent text-foreground"
        )}
      >
        <WrapText className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copyLabel}
        title={copyLabel}
        className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  ) : null

  return (
    <div
      dir="ltr"
      className="group/code relative min-w-0 max-w-full overflow-hidden rounded-lg border border-border/80 bg-sidebar"
    >
      {language && (
        <div className="flex h-8 items-center justify-between border-b border-border/60 px-3">
          <span className="min-w-0 truncate font-sans text-xs text-muted-foreground">
            {language}
          </span>
          {actions}
        </div>
      )}
      <pre
        className={cn(
          "m-0 max-w-full p-3 font-mono text-xs leading-relaxed text-foreground [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-xs",
          wrapped ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "overflow-x-auto",
          !language && code && "pr-16"
        )}
      >
        {children}
      </pre>
      {!language && actions && (
        <div className="absolute top-1.5 right-1.5 rounded-md bg-sidebar/90 opacity-100 backdrop-blur-xs transition-opacity sm:pointer-events-none sm:opacity-0 sm:group-hover/code:pointer-events-auto sm:group-hover/code:opacity-100 sm:focus-within:pointer-events-auto sm:focus-within:opacity-100">
          {actions}
        </div>
      )}
    </div>
  )
}

function nodeText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join("")
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return nodeText(node.props.children)
  return ""
}

const parts: Components = {
  // A document's own headings sit under the page's h1 and its block's h3, never beside them.
  h1: el("h3", "text-base font-medium"),
  h2: el("h4", "text-base font-medium"),
  h3: el("h5", "text-sm font-medium"),
  h4: el("h6", "text-sm font-medium"),
  a: ({ href, children }) => <a className={TEXT_LINK} href={href} target="_blank" rel="noreferrer noopener">{children}{arrow}</a>,
  img: ({ src, alt }) => <a className={TEXT_LINK} href={typeof src === "string" ? src : undefined} target="_blank" rel="noreferrer noopener">{alt || src}{arrow}</a>,
  ul: el("ul", "flex list-disc flex-col gap-1 pl-5"),
  ol: el("ol", "flex list-decimal flex-col gap-1 pl-5"),
  blockquote: el("blockquote", "border-l-2 pl-3 text-muted-foreground"),
  code: el("code", "rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"),
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => <div className="overflow-x-auto rounded-lg border"><table className="w-full text-left text-sm [overflow-wrap:normal]">{children}</table></div>,
  th: el("th", "border-b bg-muted/50 px-3 py-2 font-normal text-muted-foreground"),
  td: el("td", "border-b px-3 py-2 align-top [tr:last-child>&]:border-b-0"),
  hr: () => <hr className="border-border" />,
  // Chinese has no italic: a browser slants the glyphs instead, which reads as a rendering fault.
  // Emphasis there is weight, as Chinese typesetting does it.
  em: ({ children }) => /[\u3400-\u9fff]/.test(nodeText(children)) ? <em className="font-medium not-italic">{children}</em> : <em>{children}</em>,
}

// The parser is only fetched when some Markdown is first shown; until then the text reads as written.
const Parsed = React.lazy(async () => {
  const [{ default: ReactMarkdown }, { default: gfm }] = await Promise.all([import("react-markdown"), import("remark-gfm")])
  return { default: ({ text }: { text: string }) => <ReactMarkdown remarkPlugins={[gfm]} components={parts}>{text}</ReactMarkdown> }
})

// `breaks` keeps single line breaks, which is how Stevin writes a result; a skill's file is hard-wrapped and does not want them.
export function Markdown({ text, breaks, className }: { text: string; breaks?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 text-sm leading-relaxed [overflow-wrap:anywhere]", breaks && "[&_p]:whitespace-pre-line", className)}>
      <React.Suspense fallback={<p className="whitespace-pre-wrap">{text}</p>}><Parsed text={text} /></React.Suspense>
    </div>
  )
}
