import assert from "node:assert/strict"
import test from "node:test"

import {
  automationEventsPollInterval,
  INTEGRATION_ACTIVE_POLL_MS,
  integrationPollInterval,
  sessionMessagesPollInterval,
  sessionsListPollInterval,
  tasksPollInterval,
} from "../src/lib/polling.ts"

test("integrationPollInterval polls only while a connect, publish, or SSO flow is in progress", () => {
  assert.equal(integrationPollInterval([]), false)
  assert.equal(integrationPollInterval([{ session: { state: "done" }, publish: { state: "live" }, sso: { state: "ready" } }]), false)
  assert.equal(integrationPollInterval([{ session: { state: "pending" } }]), INTEGRATION_ACTIVE_POLL_MS)
  assert.equal(integrationPollInterval([{ publish: { state: "review_pending" } }]), INTEGRATION_ACTIVE_POLL_MS)
  assert.equal(integrationPollInterval([{ sso: { state: "pending" } }]), INTEGRATION_ACTIVE_POLL_MS)
})

test("integrationPollInterval keeps polling a connected channel until its bot runs", () => {
  const channel = { kind: "channel", connected: true, running: false, session: { state: "done" } }
  assert.equal(integrationPollInterval([channel]), INTEGRATION_ACTIVE_POLL_MS)
  assert.equal(integrationPollInterval([{ ...channel, running: true }]), false)
  assert.equal(integrationPollInterval([{ ...channel, session: { state: "error" } }]), false)
  assert.equal(integrationPollInterval([{ ...channel, kind: "toolkit" }]), false)
})

test("tasksPollInterval speeds up for active/review tasks and slows down when idle", () => {
  assert.equal(tasksPollInterval([{ status: "done" }, { status: "failed" }]), 30_000)
  assert.equal(tasksPollInterval([{ status: "done" }, { status: "in_progress" }]), 3_000)
  assert.equal(tasksPollInterval([{ status: "queued" }], { activeMs: 5_000, idleMs: 60_000 }), 5_000)
  assert.equal(tasksPollInterval([{ status: "ready_for_review" }], { activeMs: 5_000, idleMs: 60_000 }), 5_000)
  assert.equal(tasksPollInterval([], { activeMs: 5_000, idleMs: 60_000 }), 60_000)
})

test("automationEventsPollInterval polls faster only when a run is in progress", () => {
  assert.equal(automationEventsPollInterval([{ outcome: "delivered" }, { outcome: "silent" }]), 60_000)
  assert.equal(automationEventsPollInterval([{ outcome: "delivered" }, { outcome: "running" }]), 10_000)
  assert.equal(automationEventsPollInterval(undefined), 60_000)
})

test("sessionsListPollInterval adapts between active and idle workspaces", () => {
  const now = Date.parse("2026-12-12T12:00:00Z")
  assert.equal(sessionsListPollInterval([{ last_at: "2026-12-12T11:58:00Z" }], now), 15_000)
  assert.equal(sessionsListPollInterval([{ last_at: "2026-12-12T11:40:00Z" }], now), 60_000)
  assert.equal(sessionsListPollInterval([], now), 60_000)
})

test("sessionMessagesPollInterval polls active chats, cools down, and stops for historical chats", () => {
  const now = Date.parse("2026-12-12T12:00:00Z")
  assert.equal(sessionMessagesPollInterval([{ created: "2026-12-12T11:57:00Z" }], now), 5_000)
  assert.equal(sessionMessagesPollInterval([{ created: "2026-12-12T11:45:00Z" }], now), 30_000)
  assert.equal(sessionMessagesPollInterval([{ created: "2026-12-12T10:00:00Z" }], now), false)
  assert.equal(sessionMessagesPollInterval([], now), false)
})
