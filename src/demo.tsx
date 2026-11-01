// The prototype's demo switches, in the account menu and the ⌘K palette (演示), remembered in
// this browser:
// - `fresh` shows the workspace as a first login sees it (no tasks, automations, files, connected
//   integrations or MCP servers yet; the setup checklist at 0/6).
// - `stock` puts the three edits to shadcn's sources back the way `npx shadcn add` ships them, to
//   compare with and without (README §2). The overrides are a CSS block at the end of index.css
//   keyed on <html data-stock>; the component files themselves stay as edited.
import * as React from "react"

export const STOCK = [
  { key: "card", label: "Card 尺寸（圆角 16、内边距 16、间距 16）" },
  { key: "head", label: "Card 头部（不居中）" },
  { key: "avatar", label: "Avatar 描边圈" },
] as const
export type StockKey = (typeof STOCK)[number]["key"]

const KEY = "hl-demo-fresh"
const STOCK_KEY = "hl-demo-stock"
const read = () => { try { return localStorage.getItem(KEY) === "1" } catch { return false } }
const readStock = (): StockKey[] => { try { return JSON.parse(localStorage.getItem(STOCK_KEY) ?? "[]") } catch { return [] } }

const DemoContext = React.createContext<{
  fresh: boolean
  setFresh: (v: boolean) => void
  stock: StockKey[]
  toggleStock: (k: StockKey) => void
}>({ fresh: false, setFresh: () => {}, stock: [], toggleStock: () => {} })

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [fresh, set] = React.useState(read)
  const [stock, setStock] = React.useState(readStock)
  const setFresh = (v: boolean) => { set(v); try { localStorage.setItem(KEY, v ? "1" : "0") } catch { /* private window */ } }
  const toggleStock = (k: StockKey) => setStock((s) => {
    const next = s.includes(k) ? s.filter((x) => x !== k) : [...s, k]
    try { localStorage.setItem(STOCK_KEY, JSON.stringify(next)) } catch { /* private window */ }
    return next
  })
  React.useEffect(() => {
    if (stock.length) document.documentElement.dataset.stock = stock.join(" ")
    else delete document.documentElement.dataset.stock
  }, [stock])
  return <DemoContext.Provider value={{ fresh, setFresh, stock, toggleStock }}>{children}</DemoContext.Provider>
}

export const useDemo = () => React.useContext(DemoContext)
