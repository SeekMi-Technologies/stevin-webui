// What a live build gets for "@/demo": the same names with nothing in them. Its demo branches
// never run (isLiveAuth is true), so these are only there for the modules to load.
import type * as Demo from "./index"

const none = () => { throw new Error("The demo is not part of this build") }

export const tasks: typeof Demo.tasks = []
export const earlierTranscript = [] as unknown as typeof Demo.earlierTranscript
export const transcript = [] as unknown as typeof Demo.transcript
export const liveAsks: typeof Demo.liveAsks = []
export const automations: typeof Demo.automations = []
export const library: typeof Demo.library = []
export const people: typeof Demo.people = []
export const integrations: typeof Demo.integrations = []
export const mcpInstalled: typeof Demo.mcpInstalled = []
export const skills: typeof Demo.skills = []
export const daily: typeof Demo.daily = []
export const byModel: typeof Demo.byModel = []
export const demoPlans: typeof Demo.demoPlans = []
export const ME = { user: { id: "", role: "" }, scopes: {}, nav: [] } as unknown as typeof Demo.ME
export const buildDemoAuditSeed: typeof Demo.buildDemoAuditSeed = () => []
export const buildDemoSessions: typeof Demo.buildDemoSessions = () => []
export const DEMO_PROGRESS: typeof Demo.DEMO_PROGRESS = {}
export const demoReply: typeof Demo.demoReply = () => []
export const demoApi: typeof Demo.demoApi = none
