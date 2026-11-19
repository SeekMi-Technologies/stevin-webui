import * as React from "react"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { tr } from "@/i18n"

// What the question says when it is not a draft that would be lost (a call that would end).
export type GuardText = { title: string; description: string; cancel: string; confirm: string }
type Guard = { dirty: React.RefObject<boolean>; setDirty: (dirty: boolean, text?: GuardText) => void; clearDirty: () => void; request: (action: () => void) => void }
const Context = React.createContext<Guard | null>(null)

export function DraftGuardProvider({ children }: { children: React.ReactNode }) {
  const dirty = React.useRef(false)
  const [pending, setPending] = React.useState<(() => void) | null>(null)
  const [text, setText] = React.useState<GuardText>()
  const setDirty = React.useCallback((value: boolean, text?: GuardText) => { dirty.current = value; if (value) setText(text) }, [])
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
        <AlertDialogHeader><AlertDialogTitle>{text?.title ?? tr("放弃未保存的修改？")}</AlertDialogTitle><AlertDialogDescription>{text?.description ?? tr("修改尚未保存。离开后将丢弃当前草稿。")}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{text?.cancel ?? tr("继续编辑")}</AlertDialogCancel><AlertDialogAction onClick={() => { const action = pending; setPending(null); dirty.current = false; action?.() }}>{text?.confirm ?? tr("放弃修改")}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Context.Provider>
}

export const useNavigationGuard = () => React.useContext(Context)!

export function useDraftGuard(changed: boolean, text?: GuardText) {
  const { setDirty, clearDirty, request } = useNavigationGuard()
  React.useLayoutEffect(() => { setDirty(changed, text); return () => { clearDirty() } }, [changed, text, setDirty, clearDirty])
  return { discard: request, commit: (action: () => void) => { clearDirty(); action() } }
}
