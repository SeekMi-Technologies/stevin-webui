import type * as React from "react"

// One row of the plugins page, whichever list of core's it came from. The group says who can use
// it: `yours` only this person, `team` the whole workspace, `others` another member (what an admin
// sees), `available` nobody yet.
export type PluginEntry = {
  key: string
  base: "integrations" | "mcps" | "skills"
  group: "yours" | "team" | "others" | "available"
  title: string
  text: string
  url: string
  // Someone has to act on it: it must not sit behind 显示全部.
  attention?: boolean
  // The plugin that runs it (GitHub's MCP): where that plugin has a row, this one is left out.
  managedBy?: string
  // `typed` leads the line under the name with what kind of thing it is, for a list that mixes them.
  render: (typed: boolean) => React.ReactNode
}
export type PluginSource = {
  entries: PluginEntry[]
  ready: boolean
  error: unknown
  retry: () => void
  dialogs: React.ReactNode
}
