// Everything the demo build shows and answers. A live build never carries it: vite.config.ts puts
// ./live-stub.ts in its place, so anything exported here needs an empty twin there.
export * from "./data"
export { demoApi } from "./api"
export { buildDemoAuditSeed } from "./audit"
export { ME } from "./me"
export { buildDemoSessions, DEMO_PROGRESS, demoReply, type DemoSessionRecord } from "./sessions"
