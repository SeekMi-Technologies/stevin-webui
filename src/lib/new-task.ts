import { tasks as seed } from "@/demo"
import type { Task } from "@/lib/domain-labels"
import { tr } from "@/i18n"
import { dayTime } from "@/lib/time"

export const taskTitle = (goal: string) => goal.split(/\r?\n/)[0].slice(0, 40)

export function addDemoTask(goal: string): Task {
  const task: Task = {
    id: Math.max(0, ...seed.map((t) => Number(t.id))) + 1,
    title: taskTitle(goal),
    goal,
    status: "running",
    requester: tr("我"),
    source: tr("控制台"),
    day: tr("今天"),
    time: dayTime(new Date().toISOString())?.time ?? "",
    duration: "—",
    model: "gpt-5.1",
    steps: [tr("已开始")],
  }
  seed.unshift(task)
  return task
}
