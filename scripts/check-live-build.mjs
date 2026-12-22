// Run after `npm run build`: a live build must carry none of the demo's people or records.
import { readdirSync, readFileSync } from "node:fs"

const DEMO = ["林嘉禾", "陈思远", "林晓雨", "星河科技", "Jiahe Lin", "Chen Siyuan", "Siyuan Chen", "@seekmi.ai", "density-skill", "buildDemoAuditSeed"]
const dir = new URL("../dist/assets/", import.meta.url)
const found = readdirSync(dir).filter((f) => f.endsWith(".js")).flatMap((f) => {
  const text = readFileSync(new URL(f, dir), "utf8")
  return DEMO.filter((word) => text.includes(word)).map((word) => `${f}: ${word}`)
})
if (found.length) {
  console.error(`Demo data in the live build:\n${found.join("\n")}`)
  process.exit(1)
}
console.log("No demo data in the live build")
