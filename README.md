# Stevin 控制台 · shadcn/ui 参考实现

这是 Stevin 控制台换成**原生 shadcn/ui** 之后的参考效果：11 个页面，数据都是写死的演示数据（`src/data.ts`），没有接后端。用途是给实现同事看「控制台用 shadcn 组件做出来应该长什么样」，以及哪些地方需要定制。

正式控制台目前在主仓库 `src/hidden_layer/console/`（Jinja + 原生 JS + `app.css`）。两者的设计都以 Figma「Stevin Console — Design System」（`UTXG21oGFIwoX3GJb1IPMf`）为准。

## 运行

```bash
npm install
npm run dev        # http://localhost:5173（加 --port 指定端口）
npm run build      # 类型检查 + 打包
```

技术栈：React 19、Vite、TypeScript、Tailwind CSS v4、shadcn 4.22.1（`radix-nova` 风格，见 `components.json`），图标暂用 lucide。

## 和 shadcn 默认的差别（都在这几个地方）

### 1. 主题：`src/index.css`
- **颜色**：shadcn 的变量（`--background`、`--primary`、`--border`……）全部换成 Figma Color 页（节点 45:771）的值，亮色和暗色两套。另外加了几个状态色：`--info`、`--success`、`--warning`、`--danger`、`--violet` 及其 `-soft` 版本，Badge 用它们。
- **卡片没有底色**：`--card: transparent`，卡片只靠细边线和圆角，透出页面底色。弹出层（`--popover`）保留白底。
- **字号**：`text-xs` 13 / 18.2，`text-sm` 14 / 19.6，`text-base` 16 / 22.4。
- **圆角**：控件 8（`rounded-lg`），菜单 10，卡片和弹窗 12（`rounded-xl`）。

### 2. 改过的 shadcn 组件源码（只有这几处）
| 文件 | 改动 | 原因 |
|---|---|---|
| `components/ui/card.tsx` | `rounded-2xl` → `rounded-xl`；内边距 16 → 20（`--card-spacing: spacing(5)`）；标题和内容的间距 16 → 12（`gap-3`） | 卡片圆角 12，标题和内容更紧凑 |
| `components/ui/input.tsx` | `h-8` → `h-9`，左右内边距 12 | 文本框 36 高（按钮仍是 32） |
| `components/ui/select.tsx` | 默认尺寸 `h-8` → `h-9` | 和文本框一样高 |

其余 shadcn 组件都是 `npx shadcn add` 加进来的原样代码。

### 3. 新增的组合件（只用 shadcn 组件拼的，不是新组件）
- `components/page-table.tsx`：控制台的两种表格形式。
  - **`ListTable`**：可打开的列表，用在活动、自动化、资料库、成员、集成、MCP、技能。外面不包卡片；表头和行贴页面边缘；行高 60；名称 14 号中等字重，用主文字色（`NameCell`）；其他单元格用次要文字色；除数字列外都左对齐；最后一列是 ⋯ 菜单（`RowMenu`）；点整行打开详情。
  - **`CompactTable`**：要读的记录（运行历史、发票），放在 Card 里；行上下各 8，单元格用主文字色。
  - **`NameCell`**：可选的类型图标（16）或 36 方块（`LogoTile`）/ 头像，加名称和下面一行说明。
  - **`RowMenu`**：每行的 ⋯ 菜单（DropdownMenu + ghost 图标按钮），点它不会触发整行的点击。
- `components/brand.tsx`：Stevin 标志，从 Figma「🔺 Brand」（节点 2003:6，Logo/Stevin/Mark/Black）原样导出，`currentColor` 着色。浏览器标签图标是 `public/favicon.svg`（Icon/Stevin/Avatar Dark）。
- `components/status.tsx`：任务状态到 Badge 颜色的映射。

## 页面和设计要点

| 页面 | 文件 | 要点 |
|---|---|---|
| 活动 | `pages/activity.tsx` | 「开始使用」卡片；任务 ListTable：任务 / 来源 / 状态 / 时间 / ⋯；筛选用 ToggleGroup；详情和新建用 Sheet |
| 实时对话 | `pages/live.tsx` | 未改动 |
| 自动化 | `pages/automations.tsx` | ListTable：名称（触发方式图标 + 规则）/ 上次触发 / 7 天运行 / 启用开关 / ⋯ |
| 资料库 | `pages/library.tsx` | ListTable：名称 / 类型 / 大小 / 创建时间 / ⋯（文件多一个「下载」） |
| 集成 | `pages/integrations.tsx` | ListTable：集成（36 方块 + 说明）/ 状态 / 连接按钮 / ⋯（断开连接走 AlertDialog） |
| MCP | `pages/mcps.tsx` | Tabs 分「已安装 / 可接入」，两边都是 ListTable |
| 技能 | `pages/skills.tsx` | ListTable：技能 / 权限 / 状态（开关）/ ⋯；详情用 Sheet |
| 成员 | `pages/people.tsx` | ListTable：成员（灰色头像）/ 部门 / 角色（Select）/ 状态 / ⋯（第一项是复制邮箱） |
| 用量、权限 | `pages/usage.tsx`、`pages/permissions.tsx` | 未改动 |
| 账户 | `pages/account.tsx` | Claude 设置页的写法：每个分区是 FieldSet + FieldLegend，下面是 Field 行（左边标签和说明，右边控件，行之间细线）；不用卡片；窄屏自动变成上下排列；主题选择是无边框的「值 ⌄」 |

手机宽度下，表格会隐藏次要列（来源、状态、角色等），只留名称、主状态和 ⋯。

## 已知和正式控制台的差别

- **行悬停**：shadcn 表格是整行浅灰底；正式控制台是比行略宽、12 圆角的底色。
- **图标**：用的是 lucide；正式控制台用 Figma 的 164 个图标，接入时要换。
- **演示数据**：页面上的数据是写死的；「查看详情」「连接」这类操作只弹 toast，不跳转。
