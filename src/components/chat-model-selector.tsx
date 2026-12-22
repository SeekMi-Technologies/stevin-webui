// Which model answers in a conversation.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { tr } from "@/i18n"
import { MODEL_ENDPOINT, type Account, type ModelCard } from "@/lib/account"
import { api, errorText } from "@/lib/api"
import { toast } from "@/lib/toast"

const DEMO_MODELS: ModelCard[] = [
  { id: "claude-sonnet-4-5", display_name: "Claude Sonnet 4.5" },
  { id: "claude-opus-4-5", display_name: "Claude Opus 4.5" },
  { id: "gpt-5.1", display_name: "GPT-5.1" },
  { id: "gemini-2.5-pro", display_name: "Gemini 2.5 Pro" },
]

let demoChatModel: string = DEMO_MODELS[0].id
const demoModelListeners = new Set<() => void>()

function subscribeDemoModel(listener: () => void) {
  demoModelListeners.add(listener)
  return () => {
    demoModelListeners.delete(listener)
  }
}

function getDemoModel() {
  return demoChatModel
}

function setDemoModel(value: string) {
  demoChatModel = value
  for (const fn of demoModelListeners) fn()
}

export function ChatModelSelector({ live }: { live: boolean }) {
  const qc = useQueryClient()
  const demoSelected = React.useSyncExternalStore(
    subscribeDemoModel,
    getDemoModel,
    getDemoModel
  )

  const accountQuery = useQuery({
    queryKey: ["account"],
    queryFn: () => api<Account>("/api/account"),
    enabled: live,
    staleTime: 60_000,
  })

  const updateModel = useMutation({
    mutationFn: (value: string | null) =>
      api(MODEL_ENDPOINT.chat, {
        method: "PUT",
        body: { model: value },
      }),
    onSuccess: () => {
      toast.success(tr("已切换对话模型"))
      void qc.invalidateQueries({ queryKey: ["account"] })
    },
    onError: (e) => toast.error(errorText(e)),
  })

  const models = live ? accountQuery.data?.models : undefined
  const choices: ModelCard[] = live ? (models?.choices ?? []) : DEMO_MODELS
  const defaultName = live
    ? models?.deployment_default || "Auto"
    : DEMO_MODELS[0].display_name
  const defaultChoice = choices.find(
    (c) =>
      c.id === models?.deployment_default ||
      c.display_name === models?.deployment_default
  )
  const selectedId = live
    ? (models?.chat ?? defaultChoice?.id ?? "")
    : demoSelected

  const activeLabel =
    choices.find((c) => c.id === selectedId)?.display_name ??
    models?.unavailable?.chat?.display_name ??
    (selectedId || defaultName)

  const canSelect = choices.length > 0

  if (!canSelect) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground">
        <span>{activeLabel}</span>
      </span>
    )
  }

  const handleSelect = (choice: ModelCard) => {
    if (live) {
      const isDeploymentDefault =
        choice.id === models?.deployment_default ||
        choice.display_name === models?.deployment_default
      if (isDeploymentDefault) {
        if (models?.chat !== null) updateModel.mutate(null)
        return
      }
      if (choice.id !== selectedId) updateModel.mutate(choice.id)
    } else {
      if (choice.id === selectedId) return
      setDemoModel(choice.id)
      const label = choice.display_name
      toast.success(tr("已切换对话模型：{0}", [label]))
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={updateModel.isPending}
          aria-label={tr("选择对话模型")}
          className="h-7 gap-1 px-2 text-xs font-medium text-foreground/80 hover:text-foreground"
        >
          <span className="max-w-[160px] truncate">{activeLabel}</span>
          <ChevronDown className="size-3 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-52">
        {choices.map((choice) => (
          <DropdownMenuItem
            key={choice.id}
            onSelect={() => handleSelect(choice)}
            className="flex items-center justify-between gap-2"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">{choice.display_name}</span>
              {(live
                ? choice.id === models?.deployment_default ||
                  choice.display_name === models?.deployment_default
                : choice.id === DEMO_MODELS[0].id) && (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {tr("默认")}
                </span>
              )}
            </span>
            {selectedId === choice.id && (
              <Check className="size-3.5 shrink-0" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
