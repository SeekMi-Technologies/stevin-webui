import * as React from "react"
import type { Components } from "react-markdown"
import { cn } from "cn"
import { ArrowUpRight } from "lucide-react"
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
  pre: el("pre", "overflow-x-auto rounded-lg bg-sidebar p-3 text-xs leading-relaxed [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-xs"),
  table: ({ children }) => <div className="overflow-x-auto rounded-lg border"><table className="w-full text-left text-sm [overflow-wrap:normal]">{children}</table></div>,
  th: el("th", "border-b bg-muted/50 px-3 py-2 font-normal text-muted-foreground"),
  td: el("td", "border-b px-3 py-2 align-top [tr:last-child>&]:border-b-0"),
  hr: () => <hr className="border-border" />,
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
