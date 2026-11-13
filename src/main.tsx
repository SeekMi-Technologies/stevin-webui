import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "@fontsource-variable/inter"
import "@fontsource-variable/jetbrains-mono"
import "./index.css"
import { DraftGuardProvider } from "@/components/draft-guard"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { DemoProvider } from "@/demo"
import { QueryProvider } from "@/session"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryProvider>
      <ThemeProvider>
        <DemoProvider>
          <DraftGuardProvider><App /></DraftGuardProvider>
        </DemoProvider>
      </ThemeProvider>
    </QueryProvider>
  </StrictMode>
)
