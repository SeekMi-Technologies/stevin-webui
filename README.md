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

## 外壳（`src/App.tsx`）

- **侧栏** 240 宽（`--sidebar-width: 15rem`），一列平铺的导航，不分组；每项 36 高、中等字重、8 圆角。顶部是标志、「Stevin」、套餐徽标（Free）和折叠按钮；底部是你的邮箱和角色，点开是账户菜单（账户、外观、语言、退出）。
- **顶栏** 56 高、白底：只有页面名（16 半粗），右端是这一页自己的操作，用一个图标按钮发事件：活动、自动化、MCP 是「+」（新建），成员是下载（导出），实时对话是 ⋯。各页面监听自己的事件（`hl:new-task`、`hl:new-automation`、`hl:new-mcp`、`hl:export-people`）。
- **内容区** 一列 922 宽，离顶栏 32。
- **分段筛选**（「全部 14 / 自动化 2 / …」）用 shadcn 的 `Tabs` + `TabsList`：它的灰色底槽和白色选中块就是控制台的分段控件，计数是浅色数字。

## 页面和设计要点

| 页面 | 文件 | 要点 |
|---|---|---|
| 活动 | `pages/activity.tsx` | 「开始使用」卡片：标题、右侧「跳过」、进度徽标 4/6、折叠；未完成的步骤带序号在前，完成的打勾、变灰在后。「任务」标题下是分段筛选，然后是任务 ListTable：任务 / 来源 / 状态 / 时间 / ⋯ |
| 实时对话 | `pages/live.tsx` | 「语音会话」卡片铺满内容列，右上分段切换「语音 / 文字记录」 |
| 自动化 | `pages/automations.tsx` | ListTable：名称（触发方式图标 + 规则）/ 近 30 天（每天一根小柱）/ 上次触发 / ⋯（查看详情、立即运行、启用/停用） |
| 资料库 | `pages/library.tsx` | ListTable：名称 / 类型 / 大小 / 创建时间 / ⋯（文件多一个「下载」） |
| 集成 | `pages/integrations.tsx` | 分段「已接入 / 可接入」；按类型分组（聊天渠道、工具），每组一个标题加数量，下面是 ListTable：集成（36 方块 + 说明）/ 状态 / 连接 + / ⋯（断开连接走 AlertDialog） |
| MCP | `pages/mcps.tsx` | 分段「已接入 / 可接入」，两边都是 ListTable；「添加自定义 MCP」在顶栏的 + |
| 技能 | `pages/skills.tsx` | ListTable：技能 / 权限 / 状态（开关）/ ⋯；详情用 Sheet |
| 成员 | `pages/people.tsx` | 分段「全部 / 可登录 / 仅通讯录」、角色下拉、右侧搜索；ListTable：成员（灰色头像 + 邮箱）/ 状态 / 角色 / 渠道身份 / ⋯（第一项是复制邮箱） |
| 用量 | `pages/usage.tsx` | 「本计费周期」加蓝色套餐徽标，日期在右；额度条用信息蓝；下面两张卡：每日用量、按模型分解 |
| 权限 | `pages/permissions.tsx` | 搜索、「自定义权限」切换、帮助；一个框里的表格：每个角色一列（旁边的笔编辑这一列），权限分三组可折叠，组行显示每个角色有几项；格子里是勾、范围或确认档位。手机上表格在框内横向滚动 |
| 账户 | `pages/account.tsx` | 头部：头像、邮箱、角色。每个分区是标题（16 中等）和一行说明，下面一个圆角细边框的框，里面是设置行：左边标签（14 中等）和说明（13 次要色），右边控件，行之间细线。默认模型每行有自己的「保存模型」 |

手机宽度下，表格会隐藏次要列（来源、状态、角色等），只留名称、主状态和 ⋯。

## 已知和正式控制台的差别

- **行悬停**：shadcn 表格是整行浅灰底；正式控制台是比行略宽、12 圆角的底色。
- **图标**：用的是 lucide；正式控制台用 Figma 的 164 个图标，接入时要换。
- **演示数据**：页面上的数据是写死的；「查看详情」「连接」这类操作只弹 toast，不跳转。
