// The prototype's demo switch: `fresh` shows the workspace as a first login sees it (no tasks,
// automations, files, connected integrations or MCP servers yet; the setup checklist at 0/6).
// It lives in the account menu and the ⌘K palette (演示), and is remembered in this browser.
import * as React from "react"

const KEY = "hl-demo-fresh"
const read = () => { try { return localStorage.getItem(KEY) === "1" } catch { return false } }

const DemoContext = React.createContext<{ fresh: boolean; setFresh: (v: boolean) => void }>({ fresh: false, setFresh: () => {} })

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [fresh, set] = React.useState(read)
  const setFresh = (v: boolean) => { set(v); try { localStorage.setItem(KEY, v ? "1" : "0") } catch { /* private window */ } }
  return <DemoContext.Provider value={{ fresh, setFresh }}>{children}</DemoContext.Provider>
}

export const useDemo = () => React.useContext(DemoContext)
