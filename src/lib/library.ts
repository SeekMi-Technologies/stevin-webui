// What the library page works out about an item's name before asking core to change it.

// A file's name without its extension, and the extension: what a rename edits, and what core
// keeps whatever is typed.
export function splitExtension(filename: string): { stem: string; extension: string } {
  const m = /^(.*[^.].*)(\.[^.]+)$/.exec(filename)
  return m ? { stem: m[1], extension: m[2] } : { stem: filename, extension: "" }
}

// Saving this would rename nothing. The name may itself end in a space ("report .pdf"), which
// trimming alone would read as an edit.
export const sameName = (draft: string, stem: string) => draft === stem || draft.trim() === stem

// Why core would refuse this name.
export function nameProblem(name: string): "empty" | "long" | "characters" | null {
  if (!name.replace(/[.\s]/g, "")) return "empty"
  // Core counts code points, not UTF-16 units.
  if ([...name.trim()].length > NAME_MAX) return "long"
  // eslint-disable-next-line no-control-regex
  return /[/\\\u0000-\u001f\u007f]/.test(name.trim()) ? "characters" : null
}
export const NAME_MAX = 200
