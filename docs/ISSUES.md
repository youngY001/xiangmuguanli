# 问题记录（必须精简编写）

| 界面 | 问题 | 原因 | 解决方式 | 时间 |
|------|------|------|----------|------|
| 组合视图 - 项目任务完成率对比图表 | X 轴标签与底部图例（legend）重叠，文字互相遮挡 | `legend.bottom: 0` 贴底，`grid.bottom: 30` 空间不足，无法同时容纳轴标签和图例 | 将 `grid.bottom` 增大至 55，为轴标签和图例预留足够空间 | 2026-06-17 |
| 自定义仪表盘 - 速度趋势图 | 同上：X 轴标签与图例重叠 | 同上：`grid.bottom: 35` 仍然不足 | 同上：`grid.bottom` 增大至 55 | 2026-06-17 |
| 技能安装 | 使用 `npx skills add` 命令安装技能时克隆仓库超时 | 网络连接问题导致GitHub仓库克隆超时 | 使用PowerShell的Invoke-WebRequest命令直接下载SKILL.md文件 | 2026-06-17 |
| API 冒烟测试 - 认证模块 | 默认测试账号 `admin@example.com` 登录失败（401），导致 83 个端点被跳过 | `config.ts` 默认邮箱与 `seed.ts` 实际种子数据 `admin@pm.com` 不一致 | **已修复**：将 `config.ts` 默认邮箱改为 `admin@pm.com` | 2026-06-17 |
| API 冒烟测试 - 仪表盘 | `GET /dashboard/overview` 响应时间 2517ms，超过 2s 性能阈值 | 测试环境 Redis 未启动，代码已有缓存逻辑但无法命中 | **环境配置**：需启动 Redis 服务，非代码问题 | 2026-06-17 |
| 多个页面 | `Cannot read properties of undefined (reading 'color')` 运行时报错 | 访问 `STATUS_CONFIG[status]`、`PRIORITY_CONFIG[priority]` 等配置对象时未使用可选链或默认值，当传入未知的 status/priority 值时导致 undefined.color | **已修复**：为 KanbanView、RequirementListPage、SchemeListPage、SprintHeader、SprintListPage、SprintTaskTable、TaskListView、CommandPalette 等 12 处添加 `?.` 可选链和默认值 | 2026-06-17 |
| 项目详情 - 预算标签页 | `ReferenceError: searchText is not defined` 运行时报错 | 变量被重命名为 `_searchText` 但后续代码仍引用 `searchText` | **已修复**：将 `_searchText` 改回 `searchText` | 2026-06-17 |
| 项目详情 - MemberTab | `roleColors[role]` 无默认值，未知 role 时 Tag 颜色为 undefined | `roleColors[record.user?.role]` 缺少 fallback | **已修复**：添加 `\|\| '#8c8c8c'` 默认值 | 2026-06-17 |
| 需求列表页 | `ReferenceError: pageSize is not defined` 运行时报错 | 变量被重命名为 `_pageSize` 但后续代码仍引用 `pageSize` | **已修复**：将 `_pageSize` 改回 `pageSize` | 2026-06-17 |
| 方案详情页 | `ReferenceError: Cannot access 'scheme' before initialization` 运行时报错 | `projectMembers` 查询引用 `scheme?.projectId`，但被插入到 `scheme` 查询之前，导致暂时性死区错误 | **已修复**：将 `projectMembers` 查询移到 `scheme` 查询之后 | 2026-06-18 |
| 审批中心 | 反审方案时显示"花销记录不存在" | `handleReverse` 函数只处理 requirement/time_entry/cost_entry，scheme 类型 fallback 到 `reverseCostMutation` | **已修复**：添加 `reverseSchemeMutation` 和后端 `/approvals/scheme/:id/reverse` 端点 | 2026-06-18 |
| 方案详情页 | 被驳回后顶部操作按钮消失，无法编辑和重新提交 | `canEdit`/`canSubmit` 仅检查 `draft` 状态，`revision_needed` 状态不满足条件 | **已修复**：`canEdit`/`canSubmit` 增加 `revision_needed` 状态支持；新建流程图、添加关联按钮同步修复 | 2026-06-18 |
| 流程图/思维导图编辑器 | 进入编辑页面后工具栏和形状面板消失，无法操作 | 导航到流程图时，非 `draft`/`revision_needed` 状态会添加 `?readonly=true`，导致编辑器进入只读模式 | **已修复**：改为仅 `approved` 状态才进入只读模式，`submitted`/`reviewing` 状态下仍可编辑 | 2026-06-18 |

---

## 反思：为何低级错误反复出现

### 根因分析

| 问题类型 | 根因 | 占比 |
|----------|------|------|
| `CONFIG[key].color` 崩溃 | 代码中直接访问配置对象属性，未考虑 key 不存在的情况 | 12 处 |
| 变量重命名不彻底 | IDE 重命名变量时未检查所有引用，ESLint 的 `no-unused-vars` 提示加 `_` 前缀但后续引用未同步修改 | 2 处 |
| 测试覆盖不足 | API 冒烟测试只验证后端，不覆盖前端渲染逻辑；ESLint/TypeScript 无法捕获运行时类型错误 | - |

### 建立的防护机制

1. **前端组件测试**：8 个测试文件，44 个用例，全部通过：
   - `ProjectDetailPage.test.tsx` - 10 用例（渲染、配置安全、交互）
   - `TaskBoardPage.test.tsx` - 3 用例（标题、视图切换、新建按钮）
   - `RequirementListPage.test.tsx` - 2 用例（标题、搜索框）
   - `LoginPage.test.tsx` - 6 用例（表单、登录流程）
   - `GlobalSearch.test.tsx` - 5 用例（搜索框、防抖、清除）
   - `authStore.test.ts` - 6 用例（认证状态管理）
   - `themeStore.test.ts` - 6 用例（主题切换、持久化）
   - `useKeyboardShortcuts.test.ts` - 6 用例（快捷键）

2. **代码规范**：访问配置对象统一使用 `CONFIG[key]?.color || default` 模式

3. **测试修复记录**：
   - themeStore：toggleTheme 循环为 light→dark→system，非 light→dark→light
   - GlobalSearch：placeholder 文本与组件实际不匹配
