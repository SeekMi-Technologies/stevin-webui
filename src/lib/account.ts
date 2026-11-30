// GET /api/account (core console/api.py account_summary) and what the settings dialog writes back:
// POST /api/account/credentials, PUT /api/account/{chat,task,automation}-model.
export type ModelCard = { id: string; display_name: string }
export type ModelKind = "chat" | "task" | "automation"

export type Account = {
  account: { id: string; email: string | null; name: string | null; open_id: string | null } | null
  must_change_password: boolean
  identities: { feishu_open_id: string | null; feishu_available?: boolean; slack_available: boolean; slack_linked: boolean }
  whatsapp_enabled: boolean
  phone_enabled: boolean
  // Empty choices unless the caller holds models:write. null = the deployment default.
  models: {
    choices: ModelCard[]
    chat: string | null
    task: string | null
    automation: string | null
    unavailable: Record<ModelKind, ModelCard | null>
    deployment_default: string
  }
  voice: Record<string, unknown>
}

export const MODEL_ENDPOINT: Record<ModelKind, string> = {
  chat: "/api/account/chat-model",
  task: "/api/account/task-model",
  automation: "/api/account/automation-model",
}

// The select's value for "follow the deployment default" (core stores it as null).
export const DEFAULT_MODEL = "__default__"
