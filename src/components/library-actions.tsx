// Renaming, deleting and linking to a library item: the same from its row and from its own page.
import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { tr } from "@/i18n"
import { api, errorText } from "@/lib/api"
import { NAME_MAX, nameProblem, sameName, splitExtension } from "@/lib/library"
import { libraryListQuery } from "@/lib/page-queries"
import { urlOf } from "@/lib/router"
import { toast } from "@/lib/toast"

type Named = { id: string; kind: string; title: string; filename?: string }
const path = (id: string) => `/api/artifacts/${encodeURIComponent(id)}`

export const editableName = (a: Named) => a.kind === "file" ? splitExtension(a.filename ?? "") : { stem: a.title, extension: "" }

export function nameError(name: string): string | undefined {
  const problem = nameProblem(name)
  return problem === "empty" ? tr("请填写名称") : problem === "long" ? tr("名称最多 {0} 个字符", [NAME_MAX]) : problem ? tr("名称不能包含 / 或 \\") : undefined
}

export async function copyLibraryLink(id: string) {
  try {
    await navigator.clipboard.writeText(window.location.origin + urlOf(`library/${id}`))
    toast.success(tr("已复制链接"))
  } catch {
    toast.error(tr("复制失败，请重试"))
  }
}

export function useRenameLibraryItem(onDone: () => void) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api<{ id: string; title: string; filename: string }>(path(id), { method: "PATCH", body: { name } }),
    onSuccess: (saved) => {
      queries.setQueryData<{ artifacts: Named[] }>(libraryListQuery.queryKey, (list) =>
        list && { ...list, artifacts: list.artifacts.map((a) => a.id === saved.id ? { ...a, ...saved } : a) })
      queries.setQueryData<Named>(["library", saved.id], (a) => a && { ...a, ...saved })
      toast.success(tr("已保存"), { description: saved.filename || saved.title })
      onDone()
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["library"] }),
  })
}

export function RenameLibraryDialog({ a, open, onOpenChange }: { a: Named; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent><RenameForm a={a} onClose={() => onOpenChange(false)} /></DialogContent>
    </Dialog>
  )
}

// Mounted with the dialog, so each opening starts from the item's name as it is now.
function RenameForm({ a, onClose }: { a: Named; onClose: () => void }) {
  const [{ stem, extension }] = React.useState(() => editableName(a))
  const [name, setName] = React.useState(stem)
  const rename = useRenameLibraryItem(onClose)
  const error = name === stem ? undefined : nameError(name)
  const id = React.useId()
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault()
      if (sameName(name, stem)) onClose()
      else if (!nameError(name) && !rename.isPending) rename.mutate({ id: a.id, name: name.trim() })
    }}>
      <DialogHeader>
        <DialogTitle>{tr("重命名")}</DialogTitle>
        <DialogDescription className="sr-only">{tr("输入新的名称")}</DialogDescription>
      </DialogHeader>
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor={id}>{tr("名称")}</FieldLabel>
        <InputGroup>
          <InputGroupInput id={id} autoFocus value={name} maxLength={NAME_MAX} aria-invalid={!!error} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />
          {extension && <InputGroupAddon align="inline-end"><InputGroupText>{extension}</InputGroupText></InputGroupAddon>}
        </InputGroup>
        {error && <FieldError>{error}</FieldError>}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tr("取消")}</Button>
        <Button type="submit" disabled={rename.isPending || !!nameError(name)}>{tr("保存")}</Button>
      </DialogFooter>
    </form>
  )
}

// `ids` is every version the page knows of: the fallback for a core that does not say what it removed.
// onDone leaves the item's own page before its data is dropped.
export function DeleteLibraryDialog({ a, name, ids, open, onOpenChange, onDone }: { a: Named; name: string; ids: string[]; open: boolean; onOpenChange: (open: boolean) => void; onDone?: () => void }) {
  const queries = useQueryClient()
  const remove = useMutation({
    // Core answers with the ids it removed (the item and its file versions, never the
    // transcript a file was made from); an older core answers without them.
    mutationFn: () => api<{ deleted: string; ids?: string[] }>(path(a.id), { method: "DELETE" }),
    onSuccess: (done) => {
      const gone = new Set(done?.ids ?? [a.id, ...ids])
      queries.setQueryData<{ artifacts: Named[]; total: number }>(libraryListQuery.queryKey, (list) => {
        const artifacts = list?.artifacts.filter((x) => done?.ids ? !gone.has(x.id) : !(x.id === a.id || (x.kind === "file" && gone.has(x.id))))
        return list && artifacts && { ...list, artifacts, total: list.total - (list.artifacts.length - artifacts.length) }
      })
      // Drop the cached pages too, so revisiting a deleted link never shows its content.
      for (const id of gone) {
        void queries.cancelQueries({ queryKey: ["library", id], exact: true })
        queries.removeQueries({ queryKey: ["library", id], exact: true })
      }
      toast.success(tr("已删除 {0}", [name]))
      onOpenChange(false)
      onDone?.()
    },
    // Core deletes the rows in one transaction (the stored bytes follow from its queue), so a
    // failed delete changed nothing: the list stays as it is.
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: libraryListQuery.queryKey, exact: true }),
  })
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="[overflow-wrap:anywhere]">{tr("删除 {0}？", [name])}</AlertDialogTitle>
          <AlertDialogDescription>
            {a.kind === "file" ? tr("文件和它的所有版本都会删除，无法恢复。指向它的链接会失效。") : tr("逐字稿会被删除，无法恢复。指向它的链接会失效。")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={(e) => { e.preventDefault(); remove.mutate() }}>{tr("删除")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
