// Writing in a conversation: the reply box, its attachments and the + menu.
import * as React from "react"
import { ArrowUpRight, Blocks, BookOpen, Brain, Check, FileCode2, FileText, Lock, Mic, Paperclip, Plug, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { navigate } from "@/lib/router"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

export type ComposerAttachment = {
  id: string
  kind: "file" | "library" | "skill"
  label: string
}

const QUICK_LIBRARY_DOCS = [
  { id: "lib-renewal", label: "2026 Q2 企业续约台账" },
  { id: "lib-security", label: "客户安全合规清单" },
  { id: "lib-pricing", label: "产品定价与方案手册" },
  { id: "lib-weekly", label: "销售周报模板" },
]

const QUICK_CONNECTORS = [
  { id: "feishu", badge: "F", label: "飞书", connected: true },
  { id: "slack", badge: "S", label: "Slack", connected: true },
  { id: "google", badge: "G", label: "Google Workspace", connected: false },
]

const QUICK_SKILLS = [
  "deep-research",
  "feishu-sync",
  "renewal-brief",
  "weekly-summary",
  "skill-creator",
]

export function ComposerAttachmentPills({
  items,
  onRemove,
  className,
}: {
  items: ComposerAttachment[]
  onRemove: (id: string) => void
  className?: string
}) {
  if (items.length === 0) return null
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {items.map((item) => (
        <span
          key={item.id}
          className="inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-border/80 bg-muted/60 px-2 py-0.5 text-xs text-foreground"
        >
          {item.kind === "file" ? (
            <Paperclip className="size-3 shrink-0 text-muted-foreground" />
          ) : item.kind === "skill" ? (
            <FileCode2 className="size-3 shrink-0 text-muted-foreground" />
          ) : (
            <BookOpen className="size-3 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate">{item.label}</span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={tr("移除")}
            className="ml-0.5 rounded p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
    </div>
  )
}

export function ComposerAttachMenu({
  live,
  side = "bottom",
  buttonClassName,
  onAttach,
}: {
  live: boolean
  side?: "top" | "bottom"
  buttonClassName?: string
  onAttach?: (item: ComposerAttachment) => void
}) {
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [skillQuery, setSkillQuery] = React.useState("")
  const [memoryOn, setMemoryOn] = React.useState(true)

  const filteredSkills = React.useMemo(() => {
    const q = skillQuery.trim().toLowerCase()
    if (!q) return QUICK_SKILLS
    return QUICK_SKILLS.filter((s) => s.toLowerCase().includes(q))
  }, [skillQuery])

  const emitAttach = (item: ComposerAttachment) => {
    if (onAttach) {
      onAttach(item)
    } else {
      toast.success(tr("已添加「{0}」", [item.label]))
    }
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          for (const f of files) {
            emitAttach({
              id: `file:${f.name}:${f.size}:${Date.now()}`,
              kind: "file",
              label: f.name,
            })
          }
          e.target.value = ""
        }}
      />
      <DropdownMenu onOpenChange={(o) => !o && setSkillQuery("")}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={tr("添加附件或工具")}
            className={cn(
              "size-8 rounded-lg text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground",
              buttonClassName
            )}
          >
            <Plus className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side={side}
          sideOffset={6}
          className="w-56"
        >
          <DropdownMenuItem
            onSelect={() => {
              if (live) {
                toast.info(tr("附件上传将在实时对话接入后开放"))
                return
              }
              fileInputRef.current?.click()
            }}
          >
            <Paperclip className="size-3.5 text-muted-foreground" />
            <span>{tr("上传或添加文件")}</span>
          </DropdownMenuItem>

          {!live && (
            <>
              <DropdownMenuSeparator />

              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="[&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                  <BookOpen className="size-3.5 text-muted-foreground" />
                  <span>{tr("资料库")}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent sideOffset={6} className="w-56">
                  {QUICK_LIBRARY_DOCS.map((doc) => (
                    <DropdownMenuItem
                      key={doc.id}
                      onSelect={() =>
                        emitAttach({
                          id: `lib:${doc.id}`,
                          kind: "library",
                          label: doc.label,
                        })
                      }
                    >
                      <FileText className="size-3.5 text-muted-foreground" />
                      <span className="truncate">{doc.label}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => navigate("library")}>
                    <BookOpen className="size-3.5 text-muted-foreground" />
                    <span className="flex-1">{tr("管理资料库")}</span>
                    <ArrowUpRight className="size-3.5 text-muted-foreground" />
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="[&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                  <Plug className="size-3.5 text-muted-foreground" />
                  <span>{tr("技能与工具")}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent sideOffset={6} className="w-60">
                  <div className="p-1">
                    <Input
                      value={skillQuery}
                      onChange={(e) => setSkillQuery(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      placeholder={tr("搜索技能与工具")}
                      className="h-7 text-xs"
                    />
                  </div>
                  <DropdownMenuSeparator />

                  {!skillQuery.trim() && (
                    <>
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger className="[&>svg:last-child]:ml-1 [&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                          <Blocks className="size-3.5 text-muted-foreground" />
                          <span className="flex-1">{tr("连接器")}</span>
                          <span className="flex items-center gap-1">
                            {QUICK_CONNECTORS.slice(0, 2).map((c) => (
                              <span
                                key={c.id}
                                className="inline-flex size-4 items-center justify-center rounded border border-border/80 bg-muted text-[10px] font-medium text-muted-foreground"
                              >
                                {c.badge}
                              </span>
                            ))}
                          </span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent sideOffset={6} className="w-48">
                          {QUICK_CONNECTORS.map((c) => (
                            <DropdownMenuItem
                              key={c.id}
                              onSelect={() => navigate("mcps")}
                            >
                              <span className="inline-flex size-4 items-center justify-center rounded border border-border/80 bg-muted text-[10px] font-medium text-muted-foreground">
                                {c.badge}
                              </span>
                              <span className="flex-1">{c.label}</span>
                              {c.connected && <Check className="size-3.5" />}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => navigate("mcps")}>
                            <Blocks className="size-3.5 text-muted-foreground" />
                            <span className="flex-1">
                              {tr("管理 MCP 连接器")}
                            </span>
                            <ArrowUpRight className="size-3.5 text-muted-foreground" />
                          </DropdownMenuItem>
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      <DropdownMenuSeparator />
                    </>
                  )}

                  {filteredSkills.length === 0 ? (
                    <p className="px-2 py-1.5 text-xs text-muted-foreground">
                      {tr("没有匹配的技能")}
                    </p>
                  ) : (
                    filteredSkills.map((skill) => (
                      <DropdownMenuItem
                        key={skill}
                        onSelect={() =>
                          emitAttach({
                            id: `skill:${skill}`,
                            kind: "skill",
                            label: skill,
                          })
                        }
                      >
                        <FileCode2 className="size-3.5 text-muted-foreground" />
                        <span className="truncate">{skill}</span>
                      </DropdownMenuItem>
                    ))
                  )}

                  <DropdownMenuSeparator />

                  <DropdownMenuItem onSelect={() => navigate("skills")}>
                    <Plug className="size-3.5 text-muted-foreground" />
                    <span className="flex-1">{tr("添加或管理技能")}</span>
                    <ArrowUpRight className="size-3.5 text-muted-foreground" />
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault()
                  setMemoryOn((v) => {
                    const next = !v
                    toast.info(
                      next ? tr("已开启会话记忆") : tr("已关闭会话记忆")
                    )
                    return next
                  })
                }}
              >
                <Brain className="size-3.5 text-muted-foreground" />
                <span className="flex-1">{tr("记忆")}</span>
                {memoryOn && <Check className="size-3.5" />}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

export function SessionReplyComposer({ live }: { live: boolean }) {
  return (
    <div className="shrink-0 bg-background px-6 pt-1 pb-3">
      <div className="mx-auto w-full max-w-[740px]">
        <div className="border-t border-border/70" />
        <div className="mt-2 flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tr("实时对话")}
                  onClick={() => navigate("live")}
                  className="size-7 text-muted-foreground hover:text-foreground"
                >
                  <Mic className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tr("实时对话")}</TooltipContent>
            </Tooltip>
          </div>

          <span className="hidden truncate sm:inline">
            {live ? (
              <span className="inline-flex items-center gap-1">
                <Lock className="size-3 shrink-0" />
                <span>{tr("历史对话仅供查看与搜索 · 仅本人可见")}</span>
              </span>
            ) : (
              tr("Stevin 可能会出错，请核对重要信息。")
            )}
          </span>
        </div>
      </div>
    </div>
  )
}
