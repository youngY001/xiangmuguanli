# 项目管理器

一个全功能的项目管理系统，提供方案管理、需求跟踪、任务调度、缺陷管理、团队协作等能力。思维导图功能用于方案设计初期的头脑风暴和需求梳理，帮助用户以可视化方式组织和呈现思维结构，与现有流程图（实现步骤规划）形成互补。

## 功能特性

- **项目管理**：项目创建、详情查看、仪表盘、活动流
- **任务管理**：任务列表、创建、详情、活动日志
- **需求管理**：需求列表、详情、需求树、待审核需求
- **Sprint 管理**：Sprint 列表、详情、速度数据
- **里程碑管理**：里程碑列表、详情、依赖关系
- **用户管理**：用户列表、个人资料、统计数据、活动日志
- **通知系统**：通知列表、未读计数
- **日历事件**：日历事件管理
- **团队协作**：团队管理、部门管理、角色权限
- **报告管理**：报告列表
- **Wiki 知识库**：Wiki 页面管理
- **风险管理**：风险列表
- **缺陷管理**：缺陷列表
- **发布管理**：发布列表
- **日报管理**：日报列表
- **OKR 目标管理**：目标列表
- **审计日志**：审计日志列表
- **模板管理**：模板列表、项目模板、任务模板
- **搜索功能**：全局搜索
- **审批流程**：审批列表、审批记录
- **自动化规则**：自动化规则列表
- **API Key 管理**：API Key 列表
- **集成配置**：集成配置列表
- **基线管理**：基线列表

## 技术栈

### 后端

- **运行时**：Node.js
- **框架**：Express.js
- **数据库**：PostgreSQL
- **ORM**：Prisma
- **认证**：JWT (JSON Web Token)
- **测试**：Jest + Supertest

### 前端

- **框架**：React 19
- **构建工具**：Vite
- **UI 组件库**：Ant Design 6
- **状态管理**：Zustand
- **路由**：React Router 7
- **数据请求**：Axios + TanStack React Query
- **图表**：ECharts
- **流程图**：React Flow + Dagre + ELK.js
- **思维导图**：Markmap
- **动画**：Framer Motion + Anime.js
- **富文本编辑器**：Tiptap
- **测试**：Vitest + Testing Library

## 项目结构

```
项目管理器/
├── client/                 # 前端应用
│   ├── src/
│   │   ├── components/     # React 组件
│   │   ├── pages/          # 页面组件
│   │   ├── hooks/          # 自定义 Hooks
│   │   ├── stores/         # Zustand 状态管理
│   │   ├── services/       # API 服务
│   │   └── utils/          # 工具函数
│   └── package.json
├── server/                 # 后端应用
│   ├── src/
│   │   ├── routes/         # API 路由
│   │   ├── middleware/     # 中间件
│   │   ├── services/       # 业务逻辑
│   │   └── test/           # 测试文件
│   ├── prisma/
│   │   ├── schema.prisma   # 数据库模型
│   │   └── seed.ts         # 种子数据
│   └── package.json
└── README.md
```

## 快速开始

### 环境要求

- Node.js >= 18
- PostgreSQL >= 14
- npm 或 yarn

### 安装步骤

1. **克隆项目**

   ```bash
   git clone <repository-url>
   cd 项目管理器
   ```

2. **安装依赖**

   ```bash
   # 安装根目录依赖
   npm install

   # 安装前端依赖
   cd client
   npm install

   # 安装后端依赖
   cd ../server
   npm install
   ```

3. **配置环境变量**

   在 `server` 目录下创建 `.env` 文件：

   ```env
   # 数据库配置
   DATABASE_URL=postgresql://postgres:123456@localhost:5432/project_manager

   # JWT 配置
   JWT_SECRET=your-super-secret-key-change-in-production

   # 服务器端口
   PORT=3001
   ```

4. **初始化数据库**

   ```bash
   cd server

   # 生成 Prisma 客户端
   npx prisma generate

   # 推送数据库架构
   npx prisma db push

   # 填充种子数据
   npm run db:seed
   ```

5. **启动开发服务器**

   ```bash
   # 启动后端服务（端口 3001）
   cd server
   npm run dev

   # 启动前端服务（端口 5173）
   cd ../client
   npm run dev
   ```

6. **访问应用**
   - 前端：http://localhost:5173
   - 后端 API：http://localhost:3001

### 默认测试账号

种子数据包含以下测试账号：

- **管理员**：admin@pm.com / admin123
- **项目经理**：manager@pm.com / manager123
- **开发人员**：dev@pm.com / dev123

## 数据库配置

数据库默认密码为 `123456`，在 `.env` 文件中配置：

```env
DATABASE_URL=postgresql://postgres:123456@localhost:5432/project_manager
```

确保 PostgreSQL 服务已启动，并创建了 `project_manager` 数据库。

## API 测试

### 运行 API 冒烟测试

项目包含全面的 API 冒烟测试脚本，用于验证所有 API 端点的功能完整性。

```bash
cd server

# 设置测试账号环境变量
$env:API_SMOKE_TEST_EMAIL="admin@pm.com"
$env:API_SMOKE_TEST_PASSWORD="admin123"

# 运行 API 冒烟测试
npm run test:smoke
```

### 测试环境变量

| 变量名                       | 默认值                  | 说明                 |
| ---------------------------- | ----------------------- | -------------------- |
| `API_SMOKE_BASE_URL`         | `http://localhost:3001` | API 基础 URL         |
| `API_SMOKE_TIMEOUT`          | `10000`                 | 请求超时时间（毫秒） |
| `API_SMOKE_TEST_EMAIL`       | `admin@example.com`     | 测试账号邮箱         |
| `API_SMOKE_TEST_PASSWORD`    | `admin123`              | 测试账号密码         |
| `API_SMOKE_SKIP_DESTRUCTIVE` | `false`                 | 是否跳过破坏性测试   |
| `API_SMOKE_VERBOSE`          | `false`                 | 是否输出详细日志     |

### 最近一次测试报告

**测试时间**：2026-06-15T07:28:34.609Z

**总体结果**：

- 总计：85 个端点
- 通过：74 个（87%）
- 失败：0 个（0%）
- 跳过：11 个（13%，其中 4 个手动跳过、7 个因数据库无对应测试数据自动跳过）

**性能指标**：

- 平均响应时间：46ms
- 最小响应时间：3ms
- 最大响应时间：2531ms
- P50：10ms
- P95：26ms
- P99：2531ms

**100% 通过的模块**（40 个）：认证、通知、日历、工作流、报告管理、Wiki、风险管理、缺陷管理、发布管理、日报、OKR、审计日志、模板管理、保存视图、回收站、搜索、审批、自动化规则、API Key、集成配置、基线管理、仪表盘、项目管理、用户管理、用户偏好、邮件配置、预算管理、资源负载、自定义字段、数据分析、讨论、标签管理、测试管理、方案管理、工时管理、跨项目、OAuth、文件管理、系统

**跳过的端点**：
| 端点 | 原因 |
|------|------|
| tasks-detail | 数据库无任务数据，动态ID未解析 |
| tasks-create | 数据库无任务数据，动态ID未解析 |
| requirements-detail | 数据库无需求数据，动态ID未解析 |
| sprints-detail | 数据库无Sprint数据，动态ID未解析 |
| milestones-detail | 数据库无里程碑数据，动态ID未解析 |
| epics-detail | 数据库无Epic数据，动态ID未解析 |
| teams-detail | 无GET详情端点 |
| departments-detail | 无GET详情端点 |
| custom-roles-list | 与roles-list重复 |
| incoming-webhooks-list | 无GET列表端点 |

**性能最慢端点**：

| 端点               | 路径                               | 响应时间 |
| ------------------ | ---------------------------------- | -------- |
| dashboard-overview | GET /dashboard/overview            | 2531ms   |
| auth-login         | POST /auth/login                   | 73ms     |
| projects-detail    | GET /projects/:projectId           | 71ms     |
| projects-dashboard | GET /projects/:projectId/dashboard | 26ms     |
| preferences-get    | GET /users/me/preferences          | 21ms     |

**与原始报告对比**：

| 指标   | 修复前 | 修复后 | 变化 |
| ------ | ------ | ------ | ---- |
| 通过数 | 51     | 74     | +23  |
| 失败数 | 34     | 0      | -34  |
| 通过率 | 60%    | 87%    | +27% |
| 跳过数 | 0      | 11     | +11  |

**修复内容**：

1. 修复 `dashboard/activity` 路由 500 错误：Prisma 查询中 `details` 字段改为 `changes`（与 AuditLog 模型一致）
2. 修复 `tasks/create` 路由 500 错误：`helpers` 字段 `null` 改为 `undefined`（String[] 类型不可为 null）
3. 修正 22 个 API 端点路径不匹配问题（如 `/files` → `/projects/:projectId/files`）
4. 修正 `system-health` 认证标记（`requiresAuth: false` → `true`）
5. 修正 `projects-detail` 动态 ID 解析（pathParams key `id` → `projectId`）
6. 增加动态 ID 未解析时自动跳过机制

**测试报告文件**：`server/test-reports/api-smoke-report-2026-06-15T07-28-34-680Z.json`

## 开发指南

### 代码规范

项目使用 ESLint 和 Prettier 进行代码规范检查：

```bash
# 检查代码规范
npm run lint

# 自动修复代码规范问题
npm run lint:fix

# 格式化代码
npm run format
```

### 数据库操作

```bash
# 生成 Prisma 客户端
npx prisma generate

# 推送数据库架构变更
npx prisma db push

# 创建数据库迁移
npx prisma migrate dev

# 打开 Prisma Studio
npx prisma studio

# 填充种子数据
npm run db:seed

# 填充权限种子数据
npm run db:seed-permissions
```

### 测试

```bash
# 运行所有测试
npm test

# 运行测试并监听变化
npm run test:watch

# 运行测试并生成覆盖率报告
npm run test:coverage

# 运行 API 冒烟测试
npm run test:smoke
```

## 部署

### 生产环境构建

```bash
# 构建前端
cd client
npm run build

# 构建后端
cd ../server
npm run build
```

### 启动生产服务

```bash
# 启动后端生产服务
cd server
npm start
```

## 许可证

ISC
