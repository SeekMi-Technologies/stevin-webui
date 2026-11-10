import * as React from "react"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { tr } from "@/i18n"

type Guard = { dirty: React.RefObject<boolean>; setDirty: (dirty: boolean) => void; clearDirty: () => void; request: (action: () => void) => void }
const Context = React.createContext<Guard | null>(null)

export function DraftGuardProvider({ children }: { children: React.ReactNode }) {
  const dirty = React.useRef(false)
  const [pending, setPending] = React.useState<(() => void) | null>(null)
  const setDirty = React.useCallback((value: boolean) => { dirty.current = value }, [])
  const clearDirty = React.useCallback(() => { dirty.current = false }, [])
  const request = React.useCallback((action: () => void) => {
    if (dirty.current) { setPending(() => action); return }
    action()
  }, [])
  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = "" } }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [])
  return <Context.Provider value={{ dirty, setDirty, clearDirty, request }}>
    {children}
    <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{tr("放弃未保存的修改？")}</AlertDialogTitle><AlertDialogDescription>{tr("修改尚未保存。离开后将丢弃当前草稿。")}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{tr("继续编辑")}</AlertDialogCancel><AlertDialogAction onClick={() => { const action = pending; setPending(null); dirty.current = false; action?.() }}>{tr("放弃修改")}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Context.Provider>
}

export const useNavigationGuard = () => React.useContext(Context)!

export function useDraftGuard(changed: boolean) {
  const { setDirty, clearDirty, request } = useNavigationGuard()
  React.useLayoutEffect(() => { setDirty(changed); return () => { clearDirty() } }, [changed, setDirty, clearDirty])
  return { discard: request, commit: (action: () => void) => { clearDirty(); action() } }
}
