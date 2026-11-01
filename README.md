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
| `components/ui/card.tsx`（头部） | 没有描述时 `CardHeader` 垂直居中，`CardAction` 只占一行 | 单行卡片头的标题和按钮居中对齐 |

其余 shadcn 组件都是 `npx shadcn add` 加进来的原样代码。

### 3. 新增的组合件（只用 shadcn 组件拼的，不是新组件）
- `components/page-table.tsx`：控制台的两种表格形式。
  - **`ListTable`**：可打开的列表，用在活动、自动化、资料库、成员、集成、MCP、技能。外面不包卡片；单元格保留 shadcn 原生 8px 内边距（图标不贴边）；行高 60；名称 14 号中等字重，用主文字色（`NameCell`）；其他单元格用次要文字色；除数字列外都左对齐；最后一列是 ⋯ 菜单（`RowMenu`）；点整行打开详情。
  - **`CompactTable`**：要读的记录（运行历史、发票），放在 Card 里；行上下各 8，单元格用主文字色。
  - **`NameCell`**：可选的类型图标（16）或 36 方块（`LogoTile`）/ 头像，加名称和下面一行说明。
  - **`RowMenu`**：每行的 ⋯ 菜单（DropdownMenu + ghost 图标按钮），点它不会触发整行的点击。
- `components/brand.tsx`：Stevin 标志，从 Figma「🔺 Brand」（节点 2003:6，Logo/Stevin/Mark/Black）原样导出，`currentColor` 着色。浏览器标签图标是 `public/favicon.svg`（Icon/Stevin/Avatar Dark）。
- `components/status.tsx`：状态 = 彩色圆点 + 文字（无边框），进行中的点会呼吸。
- `components/detail.tsx`：二级页面的三件套，只用 `Card` 拼：`DetailHead`（48 方块、名称 + 状态、meta 行、说明，右侧放开关 / ⋯ / 主操作）、`DetailGrid`（主栏 + 300 宽侧栏，lg 以下单列）、`FactsCard`（侧栏的「标签 / 值」行）。

## 比正式控制台多走一步的地方（润色建议，第三轮）

这几处是为了更舒适、更好看而做的，正式控制台目前还不是这样，实现时可以按需采纳：

| 改动 | 用到的 shadcn 组件 | 为什么 |
|---|---|---|
| 内容区是侧栏底色上的一块白色圆角面板 | `Sidebar variant="inset"` + `SidebarInset` | 侧栏和内容有了层次，和 Claude、Linear 一样；暗色下面板比侧栏稍亮 |
| 导航项 32 高、次要色，当前项主色 | `SidebarMenuButton` 默认尺寸 | 原来 36 高的灰块太重 |
| 侧栏底部显示姓名 + 邮箱 + 展开箭头 | `SidebarMenuButton size="lg"` + `DropdownMenu` | shadcn 的 NavUser 写法，原来只有一个被截断的邮箱 |
| 顶栏右侧：「搜索… ⌘K」和带文字的主操作（「+ 新建任务」，提示快捷键 N） | `Button`、`Kbd`、`Tooltip` | 原来是一个孤零零的「+」，看不出是什么 |
| ⌘K 命令面板：跳到任意页面、新建任务/自动化/MCP、切换外观 | `Command` + `CommandDialog`（这一轮用 `npx shadcn add command` 加入，依赖 `cmdk`） | 页面多了以后最快的导航方式。注意：这个版本的 `CommandDialog` 需要自己在里面包一层 `<Command>` |
| 状态改为「彩色圆点 + 文字」，不带框 | 纯 span（见 `components/status.tsx`） | 长列表里一排色块或描边框都太吵，圆点更好扫读 |
| 实时对话的语音区只留五根会动的竖条（静音 / 未开始时静止、变淡），不要光球和标志 | 纯 span + `animate-voice-bar` | 越朴素越不抢对话内容 |
| 待确认动作卡用中性浮层（白底 + 阴影），颜色只剩一个琥珀色小圆点和「等你确认」，翻页是安静的 1 / 3 | `Card`、`Button variant="ghost"` | 整块黄色底太刺眼 |
| 卡片头只有一行时，标题和右侧操作垂直居中（shadcn 默认顶对齐，且操作跨两行） | 改了 `components/ui/card.tsx` 的 `CardHeader` / `CardAction` | 折叠的卡片里标题偏上 |
| 表格行里的下拉（成员的角色）和账户的主题选择用无边框样式，悬停才出底色 | `SelectTrigger` + `GHOST_SELECT`（`components/page-table.tsx`） | 14 行每行一个带框下拉太杂 |
| 「开始使用」更紧凑：标题下一行说明，右侧细进度条 + 4/6 + 跳过；只列剩下的步骤（描边小卡片），已完成的收进「已完成 4 项」 | `Card`、`Progress`、`Item variant="outline"`、`Collapsible` | 原来 6 行占了活动页三分之一 |
| 用量的按模型分解用图表蓝色细条 | `Progress` | 原来是粗黑条，和上面的额度条不统一 |

## 外壳（`src/App.tsx`）

- **侧栏** 240 宽（`--sidebar-width: 15rem`），一列平铺的导航，不分组；每项 36 高、中等字重、8 圆角。顶部是标志、「Stevin」、套餐徽标（Free）和折叠按钮；底部是你的邮箱和角色，点开是账户菜单（账户、外观、语言、退出）。
- **顶栏** 56 高：左边折叠按钮和页面名（16 半粗），右端是搜索（⌘K）和这一页自己的操作（带文字的按钮，发事件）：活动、自动化、MCP 是「+」（新建），成员是下载（导出），实时对话是 ⋯。各页面监听自己的事件（`hl:new-task`、`hl:new-automation`、`hl:new-mcp`、`hl:export-people`）。
- **内容区** 一列 922 宽，离顶栏 32。
- **分段筛选**（「全部 14 / 自动化 2 / …」）用 shadcn 的 `Tabs` + `TabsList`：它的灰色底槽和白色选中块就是控制台的分段控件，计数是浅色数字。

## 二级页面

自动化、资料库、集成、MCP、技能都有自己的二级页面，地址是「列表 + id」：`#automations/41`、`#library/1`、`#integrations/feishu`、`#mcps/linear`、`#skills/meeting-notes`。点整行或 ⋯ 里的「查看详情」进入，顶栏变成面包屑（「自动化 › 名称」），点前一段回列表。同一个页面组件画列表和详情，所以开关、删除这些状态在两边是同一份。

| 二级页面 | 主栏 | 侧栏 | 头部操作 |
|---|---|---|---|
| 自动化 | 做什么、运行情况（近 30 天柱状）、运行历史（CompactTable） | 触发、详情（模型、频率上限、创建人） | 编辑、立即运行、⋯（启用/停用、轮换密钥、取消自动化） |
| 资料库 · 逐字稿 | 摘要、逐字稿 | 章节、说话人 | — |
| 资料库 · 文件 | 预览（不能预览时给下载） | 详情、版本 | 下载 |
| 集成 | 未连接：连接表单；已连接：能力清单，每项已授权或「去授权」 | — | 重新连接、⋯（断开连接） |
| MCP | 工具：分段「全部 / 已允许 / 未允许」+ 搜索；按只读 / 写入 / 删除分组、可折叠，每个工具一个开关，写入和删除标「需确认」 | 连接（状态、账号、已审核数） | ⋯（测试连接、卸载）、开关；未安装时是「安装」 |
| 技能 | 做什么、完整说明（可折叠）、补充资料（可折叠） | 会访问的飞书数据 | 开关；关闭时页头下有提示 |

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
| 账户 | `pages/account.tsx` | 和二级页面同一套：`DetailHead`（头像方块、姓名 + 角色、邮箱 · 工作区），主栏是设置卡片，侧栏是「概况」和「退出登录」。每个分区是一张 `Card`：标题和说明在卡片头里，设置行在卡片里（左边标签 + 说明，右边控件，行间细线，控件统一 240 宽），要保存的分区只有一个「保存」，在卡片底部（默认模型改动后才可点，旁边有「还原」）。状态用圆点 + 文字；状态和开关在手机上也留在标签右边，输入框和下拉换到下一行。分区：登录凭据、默认模型、聊天身份、语音、外观 |

手机宽度下，表格会隐藏次要列（来源、状态、角色等），只留名称、主状态和 ⋯。

## 已知和正式控制台的差别

- **行悬停**：shadcn 表格是整行浅灰底；正式控制台是比行略宽、12 圆角的底色。
- **图标**：用的是 lucide；正式控制台用 Figma 的 164 个图标，接入时要换。
- **演示数据**：页面上的数据是写死的；「连接」「保存」这类操作只弹 toast。
