import * as React from "react"

import { ErrorPage } from "@/pages/status"

// A page that throws while drawing shows the error page in its own place, so the sidebar and the
// rest of the shell stay usable. `at` is what the page stands for (its route): when it changes
// the boundary lets the next page draw.
export class ErrorBoundary extends React.Component<{ at?: string; children: React.ReactNode }, { error: unknown; at?: string }> {
  state: { error: unknown; at?: string } = { error: null, at: this.props.at }

  static getDerivedStateFromError(error: unknown) {
    return { error }
  }

  static getDerivedStateFromProps(props: { at?: string }, state: { error: unknown; at?: string }) {
    return props.at === state.at ? null : { error: null, at: props.at }
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    return this.state.error ? <ErrorPage /> : this.props.children
  }
}
