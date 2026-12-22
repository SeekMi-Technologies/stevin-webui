// Core's library (console/routers/library.py): GET /api/artifacts and GET /api/artifacts/{id}.
export type Listed = {
  id: string; kind: string; created: string | null; chars: number; person_id: string; person_name: string
  title: string; duration_s: number; language: string; summary: string; published: boolean
  filename: string; version: number; size_bytes: number
}
export type Artifact = Omit<Listed, "person_name" | "filename" | "version" | "size_bytes"> & {
  sections: { id: string; start_s: number; end_s: number; text: string }[]
  body: string
  filename?: string; mime?: string; version?: number; size_bytes?: number
  versions?: { id: string; version: number; created: string | null }[]
  download?: string
}
