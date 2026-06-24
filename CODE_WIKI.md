# 项目管理器 Code Wiki

## 目录

1. [项目概述](#1-项目概述)
2. [技术栈](#2-技术栈)
3. [项目整体架构](#3-项目整体架构)
4. [后端架构详解](#4-后端架构详解)
5. [前端架构详解](#5-前端架构详解)
6. [数据库模型](#6-数据库模型)
7. [核心业务模块](#7-核心业务模块)
8. [关键类与函数说明](#8-关键类与函数说明)
9. [依赖关系图](#9-依赖关系图)
10. [项目运行方式](#10-项目运行方式)
11. [开发规范与流程](#11-开发规范与流程)
12. [测试体系](#12-测试体系)

---

## 1. 项目概述

### 1.1 项目简介

项目管理器是一个全功能的项目管理系统，提供方案管理、需求跟踪、任务调度、缺陷管理、团队协作等能力。系统特别强调思维导图功能用于方案设计初期的头脑风暴和需求梳理，帮助用户以可视化方式组织和呈现思维结构，与现有流程图（实现步骤规划）形成互补。

### 1.2 产品定位

- **目标用户**：项目经理、产品经理、开发团队负责人、需求分析师等需要管理项目方案和需求的专业人员
- **品牌性格**：专业、高效、清晰、可靠
- **设计原则**：
  - 任务优先：界面服务于任务完成，装饰让位于效率
  - 渐进式复杂度：基础功能直觉可用，高级功能按需展开
  - 上下文连贯：思维导图与方案、需求、任务深度关联
  - 一致性：与现有流程图、富文本编辑器保持统一的交互语言和视觉风格
  - 专业信任感：每个交互细节都值得信赖，无意外行为

### 1.3 核心功能模块

| 模块         | 功能描述                                     |
| ------------ | -------------------------------------------- |
| 项目管理     | 项目创建、详情查看、仪表盘、活动流、成员管理 |
| 任务管理     | 任务列表、创建、详情、活动日志、甘特图、看板 |
| 需求管理     | 需求列表、详情、需求树、待审核需求、需求层级 |
| Sprint 管理  | Sprint 列表、详情、速度数据、燃尽图          |
| 里程碑管理   | 里程碑列表、详情、依赖关系、甘特图           |
| 方案管理     | 思维导图、流程图、方案评审、版本管理         |
| 用户管理     | 用户列表、个人资料、统计数据、活动日志       |
| 通知系统     | 通知列表、未读计数、通知分组、免打扰         |
| 团队协作     | 团队管理、部门管理、角色权限                 |
| 报告管理     | 报告列表、自定义报表、导出（Excel/PDF）      |
| Wiki 知识库  | Wiki 页面管理、版本历史、树形结构            |
| 风险管理     | 风险列表、风险等级、缓解措施                 |
| 缺陷管理     | 缺陷列表、缺陷看板、缺陷生命周期             |
| 发布管理     | 发布列表、版本管理、发布说明                 |
| 日报管理     | 日报列表、日报汇总、工时统计                 |
| OKR 目标管理 | 目标列表、关键结果、进度跟踪                 |
| 审计日志     | 操作记录、变更追踪                           |
| 模板管理     | 项目模板、任务模板、报告模板                 |
| 搜索功能     | 全局搜索、高级搜索语法                       |
| 审批流程     | 审批列表、审批记录、审批流配置               |
| 自动化规则   | 触发器配置、动作执行、执行日志               |
| API Key 管理 | API 密钥生成、权限控制、使用统计             |
| 集成配置     | 第三方系统集成、Webhook                      |
| 基线管理     | 项目基线、版本对比                           |

---

## 2. 技术栈

### 2.1 后端技术栈

| 类别     | 技术                                         | 版本/说明 |
| -------- | -------------------------------------------- | --------- |
| 运行时   | Node.js                                      | >= 18     |
| Web 框架 | Express.js                                   | v5.x      |
| 数据库   | PostgreSQL                                   | >= 14     |
| ORM      | Prisma                                       | v5.22.0   |
| 认证     | JWT (jsonwebtoken)                           | v9.0.3    |
| 密码哈希 | bcryptjs                                     | v3.0.3    |
| 日志     | Pino                                         | v10.3.1   |
| API 文档 | Swagger (swagger-jsdoc + swagger-ui-express) | v6.x      |
| 队列     | BullMQ                                       | v5.77.6   |
| 缓存     | Redis (ioredis)                              | v5.11.0   |
| 文件存储 | MinIO                                        | v8.0.7    |
| 邮件     | Nodemailer                                   | v8.0.7    |
| 定时任务 | node-cron                                    | v4.2.1    |
| 实时通信 | Socket.IO                                    | v4.8.3    |
| 文件上传 | Multer                                       | v2.1.1    |
| 安全     | Helmet, express-rate-limit, cors             | -         |
| 权限控制 | CASL                                         | v6.8.1    |
| 测试框架 | Jest + Supertest                             | v29.x     |

### 2.2 前端技术栈

| 类别         | 技术                                          | 版本/说明                              |
| ------------ | --------------------------------------------- | -------------------------------------- |
| UI 框架      | React                                         | v19.2.6                                |
| 构建工具     | Vite                                          | v8.0.12                                |
| UI 组件库    | Ant Design                                    | v6.4.3                                 |
| 状态管理     | Zustand                                       | v5.0.13                                |
| 路由         | React Router                                  | v7.15.1                                |
| 数据请求     | Axios + TanStack React Query                  | axios v1.16.1, react-query v5.100.11   |
| 图表         | ECharts + echarts-for-react                   | echarts v6.0.0                         |
| 流程图       | React Flow + Dagre + ELK.js                   | react-flow v12.10.2                    |
| 思维导图     | Markmap (markmap-plus)                        | v0.1.6                                 |
| 动画         | Framer Motion + Anime.js                      | framer-motion v12.40.0, animejs v4.4.1 |
| 富文本编辑器 | Tiptap                                        | v3.23.4                                |
| 拖拽         | @dnd-kit/core, @dnd-kit/sortable              | -                                      |
| 提示/Toast   | Sonner                                        | v2.0.7                                 |
| 日期处理     | Day.js                                        | v1.11.20                               |
| Excel 导出   | ExcelJS + xlsx                                | -                                      |
| PDF 导出     | jsPDF + jspdf-autotable + @react-pdf/renderer | -                                      |
| 测试框架     | Vitest + Testing Library                      | vitest v1.6.0                          |
| TypeScript   | TypeScript                                    | v6.0.2                                 |
| PWA          | vite-plugin-pwa                               | v1.3.0                                 |

### 2.3 开发工具

| 类别      | 工具                    | 说明                    |
| --------- | ----------------------- | ----------------------- |
| 代码规范  | ESLint + Prettier       | 前后端分别配置          |
| Git Hooks | Husky + lint-staged     | 提交前代码检查          |
| CI/CD     | GitHub Actions          | .github/workflows/ 目录 |
| 容器化    | Docker + Docker Compose | 生产环境部署            |
| API 测试  | 自定义 API 冒烟测试框架 | server/test/api-smoke/  |

---

## 3. 项目整体架构

### 3.1 架构模式

项目采用经典的 **前后端分离** 架构，基于 **RESTful API** 进行通信。

```
┌─────────────────────────────────────────────────────────────┐
│                        客户端 (Client)                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │ React UI │  │ Zustand  │  │ React    │  │  Axios   │   │
│  │  组件    │  │  状态    │  │  Router  │  │  请求    │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              │  REST API / WebSocket
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        服务端 (Server)                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │  Express │  │  路由层  │  │  服务层  │  │  Prisma  │   │
│  │  中间件  │  │ (Routes) │  │ (Services)│  │   ORM    │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              │  SQL
                              ▼
                    ┌───────────────────┐
                    │   PostgreSQL DB   │
                    └───────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
   ┌───────────┐       ┌───────────┐       ┌───────────┐
   │   Redis   │       │   MinIO   │       │   邮件    │
   │  (缓存)   │       │ (文件存储)│       │  (通知)   │
   └───────────┘       └───────────┘       └───────────┘
```

### 3.2 目录结构

```
项目管理器/
├── client/                      # 前端应用
│   ├── public/                  # 静态资源
│   ├── src/
│   │   ├── __tests__/           # 测试文件
│   │   ├── assets/              # 资源文件
│   │   ├── components/          # React 组件
│   │   │   ├── auth/            # 认证相关组件
│   │   │   ├── automation/      # 自动化规则组件
│   │   │   ├── common/          # 通用组件
│   │   │   ├── composite/       # 复合组件
│   │   │   ├── custom-fields/   # 自定义字段组件
│   │   │   ├── feedback/        # 反馈组件
│   │   │   ├── guide/           # 引导组件
│   │   │   ├── integrations/    # 集成组件
│   │   │   ├── layout/          # 布局组件
│   │   │   ├── milestones/      # 里程碑组件
│   │   │   └── ui/              # UI 基础组件
│   │   ├── constants/           # 常量定义
│   │   ├── hooks/               # 自定义 Hooks
│   │   ├── pages/               # 页面组件
│   │   │   ├── analytics/       # 数据分析
│   │   │   ├── approvals/       # 审批中心
│   │   │   ├── audit/           # 审计日志
│   │   │   ├── auth/            # 认证页面
│   │   │   ├── budgets/         # 预算管理
│   │   │   ├── calendar/        # 日历
│   │   │   ├── cross-project/   # 跨项目视图
│   │   │   ├── daily-report/    # 日报
│   │   │   ├── dashboard/       # 仪表盘
│   │   │   ├── discussions/     # 讨论区
│   │   │   ├── epics/           # Epic 管理
│   │   │   ├── error/           # 错误页面
│   │   │   ├── files/           # 文件管理
│   │   │   ├── graphs/          # 架构图
│   │   │   ├── import/          # 数据导入
│   │   │   ├── integrations/    # 集成管理
│   │   │   ├── milestones/      # 里程碑
│   │   │   ├── notifications/   # 通知中心
│   │   │   ├── okr/             # OKR
│   │   │   ├── organization/    # 组织架构
│   │   │   ├── projects/        # 项目管理
│   │   │   ├── releases/        # 发布管理
│   │   │   ├── reports/         # 报告管理
│   │   │   ├── requirements/    # 需求管理
│   │   │   ├── risks/           # 风险与缺陷
│   │   │   ├── roadmap/         # 路线图
│   │   │   ├── roles/           # 角色管理
│   │   │   ├── scheduling/      # 进度计划
│   │   │   ├── schemes/         # 方案管理
│   │   │   ├── search/          # 搜索
│   │   │   ├── settings/        # 系统设置
│   │   │   ├── sprints/         # Sprint
│   │   │   ├── standup/         # 站会
│   │   │   ├── system/          # 系统健康
│   │   │   ├── tags/            # 标签管理
│   │   │   ├── tasks/           # 任务看板
│   │   │   ├── templates/       # 模板管理
│   │   │   ├── tests/           # 测试管理
│   │   │   ├── time/            # 工时
│   │   │   ├── trash/           # 回收站
│   │   │   ├── users/           # 用户管理
│   │   │   ├── wiki/            # Wiki
│   │   │   └── workflows/       # 工作流
│   │   ├── services/            # API 服务层
│   │   ├── stores/              # Zustand 状态管理
│   │   ├── styles/              # 样式文件
│   │   ├── test/                # 测试配置
│   │   ├── types/               # TypeScript 类型
│   │   ├── utils/               # 工具函数
│   │   ├── App.tsx              # 应用根组件
│   │   └── main.tsx             # 入口文件
│   ├── index.html
│   ├── vite.config.ts           # Vite 配置
│   ├── vitest.config.ts         # Vitest 配置
│   └── package.json
│
├── server/                      # 后端应用
│   ├── prisma/                  # 数据库相关
│   │   ├── schema.prisma        # 数据模型定义
│   │   ├── seed.ts              # 种子数据
│   │   ├── seed-permissions.ts  # 权限种子数据
│   │   └── migrations/          # 数据库迁移
│   ├── scripts/                 # 脚本工具
│   ├── src/
│   │   ├── __tests__/           # 测试文件
│   │   ├── config/              # 配置模块
│   │   │   ├── database.ts      # 数据库配置
│   │   │   ├── env.ts           # 环境变量
│   │   │   └── logger.ts        # 日志配置
│   │   ├── middleware/          # 中间件
│   │   │   ├── apiKeyAuth.ts    # API Key 认证
│   │   │   ├── auth.ts          # JWT 认证
│   │   │   ├── authorize.ts     # 权限授权
│   │   │   ├── errorHandler.ts  # 错误处理
│   │   │   └── roleAuth.ts      # 角色认证
│   │   ├── routes/              # API 路由（60+ 路由文件）
│   │   ├── services/            # 业务服务层
│   │   │   ├── auditService.ts       # 审计服务
│   │   │   ├── automationEngine.ts   # 自动化引擎
│   │   │   ├── backupService.ts      # 备份服务
│   │   │   ├── cacheService.ts       # 缓存服务
│   │   │   ├── emailService.ts       # 邮件服务
│   │   │   ├── minioService.ts       # MinIO 文件服务
│   │   │   ├── notificationGroupService.ts  # 通知分组
│   │   │   ├── queueService.ts       # 队列服务
│   │   │   ├── schedulerService.ts   # 定时调度
│   │   │   ├── socketService.ts      # Socket.IO 服务
│   │   │   └── zentaoImportService.ts # 禅道导入服务
│   │   ├── test/                # 测试配置与工具
│   │   ├── types/               # TypeScript 类型扩展
│   │   ├── utils/               # 工具函数
│   │   └── index.ts             # 应用入口
│   ├── uploads/                 # 上传文件存储
│   ├── jest.config.ts           # Jest 配置
│   └── package.json
│
├── docs/                        # 项目文档
├── .github/                     # GitHub 配置
│   └── workflows/               # CI/CD 工作流
├── .husky/                      # Git Hooks
├── docker-compose.yml           # Docker Compose 配置
└── package.json                 # 根目录包配置
```

---

## 4. 后端架构详解

### 4.1 入口与启动流程

**入口文件**: [server/src/index.ts](file:///d:/桌面/trae项目/项目管理器/server/src/index.ts)

#### 启动流程

1. **环境变量加载**: 使用 `dotenv` 加载 `.env` 文件
2. **Express 应用创建**: 初始化 Express 实例
3. **Swagger 配置**: 非生产环境启用 API 文档 (`/api-docs`)
4. **中间件注册**:
   - 速率限制 (`express-rate-limit`, 15分钟2000次)
   - CORS (支持本地网络 IP 和配置的域名)
   - Helmet 安全头
   - Morgan 请求日志
   - 请求体解析 (JSON, 10MB 限制)
   - 响应压缩 (compression)
5. **路由挂载**: 所有 API 路由挂载到 `/api` 前缀
6. **错误处理**: 全局错误处理中间件
7. **HTTP 服务器创建**: 用于 Socket.IO 挂载
8. **Socket.IO 初始化**: 实时通信
9. **服务启动**: 监听指定端口
10. **服务初始化**:
    - 数据库连接池预热 (5个连接并发查询)
    - MinIO 初始化 (失败不阻塞)
    - 本地文件存储初始化 (降级方案)
    - 从数据库加载系统配置 (OAuth, SMTP)
    - 邮件服务初始化
    - 定时任务调度器初始化
    - 默认工作流检查与创建

#### 优雅关闭

系统支持 `SIGTERM` 和 `SIGINT` 信号的优雅关闭：

- 关闭 Socket.IO 连接
- 断开 Redis 缓存连接
- 断开 Prisma 数据库连接
- 关闭 HTTP 服务器
- 10秒超时强制退出

### 4.2 路由系统

**路由索引**: [server/src/routes/index.ts](file:///d:/桌面/trae项目/项目管理器/server/src/routes/index.ts)

项目采用 **模块化路由** 设计，共包含 60+ 个路由文件，按业务领域划分：

#### 核心业务路由

| 路由文件          | 路径前缀    | 功能描述                           |
| ----------------- | ----------- | ---------------------------------- |
| `auth.ts`         | `/auth`     | 认证：登录、注册、OAuth、刷新Token |
| `projects.ts`     | `/projects` | 项目 CRUD、仪表盘、成员管理        |
| `requirements.ts` | -           | 需求管理（挂在项目下）             |
| `tasks.ts`        | -           | 任务管理（挂在项目下）             |
| `milestones.ts`   | -           | 里程碑管理                         |
| `sprints.ts`      | -           | Sprint 管理                        |
| `epics.ts`        | -           | Epic 管理                          |
| `workflows.ts`    | -           | 工作流管理                         |
| `files.ts`        | -           | 文件管理                           |

#### 协作与沟通路由

| 路由文件           | 路径前缀         | 功能描述 |
| ------------------ | ---------------- | -------- |
| `notifications.ts` | `/notifications` | 通知管理 |
| `discussions.ts`   | -                | 讨论区   |
| `calendar.ts`      | -                | 日历事件 |
| `dailyReports.ts`  | -                | 日报管理 |

#### 管理与配置路由

| 路由文件              | 路径前缀             | 功能描述   |
| --------------------- | -------------------- | ---------- |
| `users.ts`            | `/users`             | 用户管理   |
| `departments.ts`      | -                    | 部门管理   |
| `teams.ts`            | -                    | 团队管理   |
| `customRoles.ts`      | -                    | 自定义角色 |
| `system-roles.ts`     | `/system-roles`      | 系统角色   |
| `tags.ts`             | -                    | 标签管理   |
| `customFields.ts`     | -                    | 自定义字段 |
| `savedViews.ts`       | -                    | 保存视图   |
| `taskTemplates.ts`    | -                    | 任务模板   |
| `projectTemplates.ts` | `/project-templates` | 项目模板   |

#### 质量与流程路由

| 路由文件                  | 路径前缀 | 功能描述   |
| ------------------------- | -------- | ---------- |
| `risks.ts`                | -        | 风险管理   |
| `defects.ts`              | -        | 缺陷管理   |
| `tests.ts`                | -        | 测试管理   |
| `releases.ts`             | -        | 发布管理   |
| `approvals.ts`            | -        | 审批管理   |
| `approvalRecordRoutes.ts` | -        | 审批记录   |
| `automationRules.ts`      | -        | 自动化规则 |

#### 分析与报告路由

| 路由文件              | 路径前缀 | 功能描述   |
| --------------------- | -------- | ---------- |
| `dashboard.ts`        | -        | 仪表盘     |
| `dashboardWidgets.ts` | -        | 仪表盘组件 |
| `reports.ts`          | -        | 报告管理   |
| `analytics.ts`        | -        | 数据分析   |
| `resourceLoad.ts`     | -        | 资源负载   |
| `budgets.ts`          | -        | 预算管理   |
| `timeEntries.ts`      | -        | 工时管理   |
| `objectives.ts`       | -        | OKR 目标   |

#### 系统与集成路由

| 路由文件              | 路径前缀    | 功能描述     |
| --------------------- | ----------- | ------------ |
| `auditLogs.ts`        | -           | 审计日志     |
| `apiKeys.ts`          | `/api-keys` | API Key 管理 |
| `integrations.ts`     | -           | 系统集成     |
| `backup.ts`           | -           | 数据备份     |
| `backupSchedule.ts`   | -           | 备份计划     |
| `smtpConfig.ts`       | -           | SMTP 配置    |
| `oauthConfig.ts`      | -           | OAuth 配置   |
| `importRoutes.ts`     | `/import`   | 数据导入     |
| `health.ts`           | `/system`   | 系统健康检查 |
| `search.ts`           | `/search`   | 全局搜索     |
| `trash.ts`            | `/trash`    | 回收站       |
| `incomingWebhooks.ts` | -           | 传入 Webhook |
| `crossProject.ts`     | -           | 跨项目视图   |
| `baselines.ts`        | -           | 基线管理     |
| `schemes.ts`          | -           | 方案管理     |

### 4.3 中间件体系

#### 4.3.1 认证中间件

**文件**: [server/src/middleware/auth.ts](file:///d:/桌面/trae项目/项目管理器/server/src/middleware/auth.ts)

**核心函数**: `authenticate(req, res, next)`

支持两种认证方式：

1. **JWT Bearer Token** (优先)
   - 从 `Authorization: Bearer <token>` 头部提取
   - 使用 JWT 密钥验证签名
   - 从 payload 中提取 userId, role, username
   - 直接构建 req.user，跳过数据库查询（性能优化）

2. **API Key** (fallback)
   - 从 `x-api-key` 头部提取
   - 使用 SHA-256 HMAC 哈希后查找
   - 支持 keyPrefix 快速索引
   - 检查有效期和激活状态
   - 异步更新最后使用时间

#### 4.3.2 授权中间件

**文件**: [server/src/middleware/authorize.ts]

基于 CASL 的权限控制，支持：

- 按模块 + 动作粒度的权限检查
- 系统级角色权限
- 项目级角色权限

#### 4.3.3 错误处理中间件

**文件**: [server/src/middleware/errorHandler.ts](file:///d:/桌面/trae项目/项目管理器/server/src/middleware/errorHandler.ts)

统一的错误处理，分类处理：

| 错误类型                  | 处理方式                  | HTTP 状态码 |
| ------------------------- | ------------------------- | ----------- |
| Prisma P2002 (唯一约束)   | 返回 "数据已存在"         | 409         |
| Prisma P2025 (记录不存在) | 返回 "资源不存在"         | 404         |
| Prisma 其他已知错误       | 返回 "数据库操作失败"     | 400         |
| Prisma 验证错误           | 返回 "请求数据格式不正确" | 400         |
| JWT 过期                  | 返回 "认证令牌已过期"     | 401         |
| JWT 其他错误              | 返回 "认证令牌无效"       | 401         |
| 通用错误                  | 使用 err.status 或 500    | 500         |

### 4.4 服务层

服务层封装核心业务逻辑，与路由层分离：

| 服务         | 文件                               | 职责                                 |
| ------------ | ---------------------------------- | ------------------------------------ |
| 审计服务     | `auditService.ts`                  | 记录 CRUD 操作审计日志、字段差异比较 |
| 自动化引擎   | `automationEngine.ts`              | 执行自动化规则、条件评估、动作执行   |
| 备份服务     | `backupService.ts`                 | 数据备份与恢复                       |
| 缓存服务     | `cacheService.ts`                  | Redis 缓存操作                       |
| 邮件服务     | `emailService.ts`                  | 邮件发送、模板渲染                   |
| MinIO 服务   | `minioService.ts`                  | 对象存储文件操作                     |
| 本地存储服务 | `localStorageService.ts`           | 本地文件系统存储（降级方案）         |
| 通知分组服务 | `notificationGroupService.ts`      | 通知分组聚合                         |
| 通知偏好服务 | `notificationPreferenceService.ts` | 通知推送偏好检查                     |
| 队列服务     | `queueService.ts`                  | BullMQ 异步任务队列                  |
| 定时调度服务 | `schedulerService.ts`              | node-cron 定时任务                   |
| Socket 服务  | `socketService.ts`                 | Socket.IO 实时通信                   |
| OAuth 服务   | `oauthService.ts`                  | 第三方 OAuth 认证                    |
| 集成推送服务 | `integrationPushService.ts`        | 第三方系统集成推送                   |
| 禅道导入服务 | `zentaoImportService.ts`           | 禅道数据导入                         |

---

## 5. 前端架构详解

### 5.1 入口与初始化

**入口文件**: [client/src/main.tsx](file:///d:/桌面/trae项目/项目管理器/client/src/main.tsx)
**根组件**: [client/src/App.tsx](file:///d:/桌面/trae项目/项目管理器/client/src/App.tsx)

#### 应用层级 Providers

```
ErrorBoundary
  └── ConfigProvider (Ant Design, 中文本地化, 主题配置)
        └── AntApp (Ant Design App 组件，提供 message/notification/modal 上下文)
              └── QueryClientProvider (React Query)
                    └── BrowserRouter (React Router)
                          ├── NetworkStatusBar (网络状态提示)
                          ├── Toaster (全局 Toast)
                          └── Suspense (懒加载加载态)
                                └── Routes (路由配置)
```

#### React Query 配置

- **重试策略**: 失败重试 1 次
- **窗口聚焦重取**: 禁用
- **重新连接重取**: 启用
- **数据过期时间**: 2 分钟
- **缓存保留时间**: 5 分钟
- **Mutation 错误**: 全局日志输出

### 5.2 路由系统

采用 **React Router v7**，支持：

- 路由懒加载 (`React.lazy` + `Suspense`)
- 嵌套路由 (MainLayout 下的子路由)
- 路由守卫 (`ProtectedRoute` 组件)
- 角色权限控制

#### 路由分类

**公开路由**:

- `/login` - 登录页
- `/register` - 注册页
- `/oauth-callback` - OAuth 回调页

**受保护路由** (MainLayout 内):

- 仪表盘、项目管理、需求管理、任务调度、报告、设置等 60+ 页面

**全屏路由** (无侧边栏和顶部导航):

- `/schemes/:schemeId/flowcharts/:flowchartId` - 流程图编辑器
- `/schemes/:schemeId/mindmaps/:mindmapId` - 思维导图编辑器

**错误页面**:

- `/forbidden` - 403 禁止访问
- `*` - 404 页面未找到

#### 路由守卫 ProtectedRoute

功能：

1. 检查 token 是否存在
2. 验证 JWT token 是否过期
3. 检查角色权限 (可选 `requiredRole` 参数)
4. 未登录或过期时重定向到 `/login`

### 5.3 状态管理

使用 **Zustand** 进行状态管理，采用模块化 store 设计：

| Store      | 文件                   | 职责                                       |
| ---------- | ---------------------- | ------------------------------------------ |
| authStore  | `stores/authStore.ts`  | 用户认证状态、登录/注册/登出、权限检查     |
| themeStore | `stores/themeStore.ts` | 主题切换 (light/dark/system)、系统偏好监听 |
| tabStore   | `stores/tabStore.ts`   | 标签页状态管理                             |

#### authStore 核心方法

```typescript
login(account, password); // 登录，支持邮箱/工号登录
register(data); // 注册新用户
logout(); // 登出，清除本地存储和 Socket
fetchCurrentUser(); // 获取当前用户完整信息
hasModuleAccess(module); // 检查模块访问权限
hasPermission(module, action); // 检查具体权限
getSystemRoleNames(); // 获取用户系统角色名称列表
```

#### themeStore 核心特性

- 支持三种主题模式: `light` / `dark` / `system`
- 监听系统主题偏好变化
- localStorage 持久化主题设置
- 自动应用 CSS 类名到 document root

### 5.4 API 服务层

**核心文件**: [client/src/services/api.ts](file:///d:/桌面/trae项目/项目管理器/client/src/services/api.ts)

基于 **Axios** 封装的 HTTP 客户端：

#### 请求拦截器

- 自动从 localStorage 读取 token
- 添加 `Authorization: Bearer <token>` 头部

#### 响应拦截器

- **401 错误**: 清除 token，跳转到登录页
- **403 错误**: 显示全局错误提示
- **非 GET 请求 + 5xx**: 显示全局 Toast 错误
- **GET 请求错误**: 由各组件自行处理，不弹全局 Toast

#### 错误消息映射

内置 12 种常见 HTTP 状态码的中文错误消息映射，支持从响应体中提取更具体的错误信息。

#### 服务模块

| 服务文件           | 功能                    |
| ------------------ | ----------------------- |
| `api.ts`           | 基础 Axios 实例和拦截器 |
| `tasks.ts`         | 任务相关 API            |
| `requirements.ts`  | 需求相关 API            |
| `dashboard.ts`     | 仪表盘数据 API          |
| `notifications.ts` | 通知 API                |
| `reports.ts`       | 报告 API                |
| `defects.ts`       | 缺陷 API                |
| `customFields.ts`  | 自定义字段 API          |
| `exportService.ts` | 导出服务 (Excel/PDF)    |
| `savedViews.ts`    | 保存视图 API            |
| `taskTemplates.ts` | 任务模板 API            |
| `templates.ts`     | 项目模板 API            |
| `timeEntries.ts`   | 工时 API                |
| `trash.ts`         | 回收站 API              |
| `socket.ts`        | Socket.IO 客户端        |

### 5.5 组件体系

采用 **分层组件** 设计：

```
pages/ (页面级组件)
  └── components/ (页面内子组件)
        └── hooks/ (页面级自定义 hooks)
              └── utils/ (页面级工具函数)

components/ (通用组件)
  ├── ui/ (基础 UI 组件)
  ├── common/ (通用业务组件)
  ├── composite/ (复合组件)
  ├── layout/ (布局组件)
  ├── feedback/ (反馈组件)
  ├── auth/ (认证组件)
  ├── milestones/ (里程碑组件)
  ├── automation/ (自动化组件)
  ├── custom-fields/ (自定义字段组件)
  ├── guide/ (引导组件)
  └── integrations/ (集成组件)
```

#### UI 基础组件 (components/ui/)

| 组件               | 功能                |
| ------------------ | ------------------- |
| `AnimatedCounter`  | 动画计数器          |
| `BackToTop`        | 返回顶部            |
| `Confetti`         | 彩花庆祝效果        |
| `HighlightText`    | 高亮文本 (搜索结果) |
| `LazyChart`        | 懒加载图表          |
| `ShortcutHelp`     | 快捷键帮助          |
| `SpotlightCard`    | 聚光灯卡片          |
| `SystemPageLayout` | 系统页面布局        |

#### 布局组件 (components/layout/)

| 组件                | 功能                                |
| ------------------- | ----------------------------------- |
| `MainLayout`        | 主布局 (侧边栏 + 顶部导航 + 内容区) |
| `ErrorBoundary`     | 错误边界                            |
| `MobileBottomNav`   | 移动端底部导航                      |
| `NotificationPanel` | 通知面板                            |
| `TabBar`            | 标签栏                              |

#### 反馈组件 (components/feedback/)

| 组件                 | 功能         |
| -------------------- | ------------ |
| `ChartErrorBoundary` | 图表错误边界 |
| `ConfirmDeleteModal` | 删除确认弹窗 |
| `EmptyState`         | 空状态       |
| `NetworkStatusBar`   | 网络状态条   |
| `SkeletonLoader`     | 骨架屏加载   |

#### 复合组件 (components/composite/)

| 组件                  | 功能             |
| --------------------- | ---------------- |
| `ActivityLog`         | 活动日志         |
| `BatchOperationsBar`  | 批量操作栏       |
| `CommandPalette`      | 命令面板 (Cmd+K) |
| `ExportConfigModal`   | 导出配置弹窗     |
| `FilePreview`         | 文件预览         |
| `GlobalSearch`        | 全局搜索         |
| `MentionEditor`       | @提及编辑器      |
| `ProjectHealthCard`   | 项目健康卡片     |
| `QuickCreateModal`    | 快速创建弹窗     |
| `TaskTemplateManager` | 任务模板管理器   |
| `ViewSelector`        | 视图选择器       |

### 5.6 自定义 Hooks

| Hook                   | 文件                            | 功能             |
| ---------------------- | ------------------------------- | ---------------- |
| `useBreadcrumb`        | `hooks/useBreadcrumb.ts`        | 面包屑导航       |
| `useChartTheme`        | `hooks/useChartTheme.ts`        | 图表主题适配     |
| `useExport`            | `hooks/useExport.ts`            | 数据导出         |
| `useFormDraft`         | `hooks/useFormDraft.ts`         | 表单草稿自动保存 |
| `useFormModal`         | `hooks/useFormModal.ts`         | 表单弹窗状态管理 |
| `useKeyboardShortcuts` | `hooks/useKeyboardShortcuts.ts` | 键盘快捷键       |
| `useLongPress`         | `hooks/useLongPress.ts`         | 长按事件         |
| `useNetworkStatus`     | `hooks/useNetworkStatus.ts`     | 网络状态监听     |
| `useOnlineUsers`       | `hooks/useOnlineUsers.ts`       | 在线用户列表     |
| `usePermission`        | `hooks/usePermission.ts`        | 权限检查         |
| `useRecentVisits`      | `hooks/useRecentVisits.ts`      | 最近访问记录     |
| `useSavedView`         | `hooks/useSavedView.ts`         | 保存视图管理     |
| `useUndo`              | `hooks/useUndo.ts`              | 撤销/重做操作    |
| `useViewPreference`    | `hooks/useViewPreference.ts`    | 视图偏好设置     |

### 5.7 样式体系

```
styles/
├── base/
│   ├── reset.css          # 样式重置
│   ├── tokens.css         # 设计令牌 (CSS 变量)
│   ├── animations.css     # 动画定义
│   └── utilities.css      # 工具类
├── components/
│   ├── ant-design-overrides.css  # Ant Design 覆盖
│   └── custom-components.css     # 自定义组件样式
└── themes/
    └── dark.css           # 暗色主题
```

---

## 6. 数据库模型

### 6.1 数据模型概览

**Schema 文件**: [server/prisma/schema.prisma](file:///d:/桌面/trae项目/项目管理器/server/prisma/schema.prisma)

项目使用 **PostgreSQL** 数据库，通过 **Prisma ORM** 进行数据访问。共包含 60+ 个数据模型。

#### 系统模型

| 模型                   | 表名                    | 描述                 |
| ---------------------- | ----------------------- | -------------------- |
| `SystemPermission`     | system_permissions      | 系统权限定义         |
| `SystemRole`           | system_roles            | 系统角色             |
| `SystemRolePermission` | system_role_permissions | 角色-权限关联        |
| `UserSystemRole`       | user_system_roles       | 用户-系统角色关联    |
| `SystemSettings`       | system_settings         | 系统设置 (key-value) |
| `AuditLog`             | audit_logs              | 审计日志             |

#### 用户与组织模型

| 模型         | 表名        | 描述            |
| ------------ | ----------- | --------------- |
| `User`       | users       | 用户            |
| `Department` | departments | 部门 (树形结构) |
| `Team`       | teams       | 团队            |
| `ApiKey`     | api_keys    | API 密钥        |

#### 项目核心模型

| 模型            | 表名            | 描述           |
| --------------- | --------------- | -------------- |
| `Project`       | projects        | 项目           |
| `ProjectMember` | project_members | 项目成员       |
| `CustomRole`    | custom_roles    | 项目自定义角色 |
| `MemberRole`    | member_roles    | 成员-角色关联  |

#### 工作项模型

| 模型             | 表名              | 描述                |
| ---------------- | ----------------- | ------------------- |
| `Epic`           | epics             | 史诗 (大型需求)     |
| `Requirement`    | requirements      | 需求 (树形层级)     |
| `Task`           | tasks             | 任务 (支持子任务)   |
| `TaskAssignee`   | task_assignees    | 任务经办人          |
| `TaskDependency` | task_dependencies | 任务依赖关系        |
| `TaskComment`    | task_comments     | 任务评论 (支持回复) |
| `TaskTag`        | task_tags         | 任务-标签关联       |

#### 迭代与里程碑

| 模型                  | 表名                   | 描述       |
| --------------------- | ---------------------- | ---------- |
| `Sprint`              | sprints                | 迭代       |
| `Milestone`           | milestones             | 里程碑     |
| `MilestoneDependency` | milestone_dependencies | 里程碑依赖 |

#### 工作流模型

| 模型                 | 表名                 | 描述         |
| -------------------- | -------------------- | ------------ |
| `Workflow`           | workflows            | 工作流定义   |
| `WorkflowState`      | workflow_states      | 工作流状态   |
| `WorkflowTransition` | workflow_transitions | 状态转换规则 |

#### 方案管理模型

| 模型                 | 表名                  | 描述         |
| -------------------- | --------------------- | ------------ |
| `Scheme`             | schemes               | 方案         |
| `SchemeVersion`      | scheme_versions       | 方案版本     |
| `SchemeAssociation`  | scheme_associations   | 方案关联     |
| `SchemeReview`       | scheme_reviews        | 方案评审     |
| `SchemeComment`      | scheme_comments       | 方案评论     |
| `SchemeCostEstimate` | scheme_cost_estimates | 方案成本估算 |

#### 质量管理模型

| 模型            | 表名            | 描述         |
| --------------- | --------------- | ------------ |
| `Risk`          | risks           | 风险         |
| `Defect`        | defects         | 缺陷         |
| `DefectComment` | defect_comments | 缺陷评论     |
| `DefectTag`     | defect_tags     | 缺陷标签     |
| `TestPlan`      | test_plans      | 测试计划     |
| `TestSuite`     | test_suites     | 测试套件     |
| `TestCase`      | test_cases      | 测试用例     |
| `TestExecution` | test_executions | 测试执行记录 |

#### 扩展模型

| 模型              | 表名               | 描述     |
| ----------------- | ------------------ | -------- |
| `Release`         | releases           | 发布     |
| `Objective`       | objectives         | OKR 目标 |
| `KeyResult`       | key_results        | 关键结果 |
| `Budget`          | budgets            | 预算     |
| `BudgetCategory`  | budget_categories  | 预算分类 |
| `CostEntry`       | cost_entries       | 成本条目 |
| `TimeEntry`       | time_entries       | 工时记录 |
| `DailyReport`     | daily_reports      | 日报     |
| `DailyReportItem` | daily_report_items | 日报条目 |
| `CompiledReport`  | compiled_reports   | 汇总报告 |

#### 内容与协作模型

| 模型              | 表名               | 描述                |
| ----------------- | ------------------ | ------------------- |
| `WikiPage`        | wiki_pages         | Wiki 页面 (树形)    |
| `WikiVersion`     | wiki_versions      | Wiki 版本历史       |
| `Discussion`      | discussions        | 讨论主题            |
| `DiscussionReply` | discussion_replies | 讨论回复            |
| `Notification`    | notifications      | 通知                |
| `FileRecord`      | file_records       | 文件记录 (支持版本) |
| `Report`          | reports            | 报告                |
| `ReportTemplate`  | report_templates   | 报告模板            |
| `Tag`             | tags               | 标签                |

#### 自动化与集成模型

| 模型                     | 表名                      | 描述         |
| ------------------------ | ------------------------- | ------------ |
| `AutomationRule`         | automation_rules          | 自动化规则   |
| `AutomationExecutionLog` | automation_execution_logs | 执行日志     |
| `Integration`            | integrations              | 系统集成     |
| `ApprovalRecord`         | approval_records          | 审批记录     |
| `DashboardWidget`        | dashboard_widgets         | 仪表盘组件   |
| `CustomField`            | custom_fields             | 自定义字段   |
| `CustomFieldValue`       | custom_field_values       | 自定义字段值 |
| `SavedView`              | saved_views               | 保存视图     |
| `TaskTemplate`           | task_templates            | 任务模板     |
| `ProjectTemplate`        | project_templates         | 项目模板     |
| `Baseline`               | baselines                 | 基线         |

### 6.2 核心实体关系

```
User (1) ──── (N) ProjectMember (N) ──── (1) Project
  │                                          │
  │                                          ├── Epic (1) ── (N) Requirement
  │                                          │                  │
  │                                          │                  └── Task (1) ── (N) SubTask
  │                                          │                       │
  │                                          │                       ├── TaskAssignee (N) ── User
  │                                          │                       ├── TaskDependency
  │                                          │                       ├── TaskComment
  │                                          │                       └── TimeEntry
  │                                          │
  │                                          ├── Sprint (1) ── (N) Task
  │                                          ├── Milestone (1) ── (N) Task
  │                                          ├── Workflow ── WorkflowState ── WorkflowTransition
  │                                          ├── WikiPage (树形)
  │                                          ├── Risk / Defect / TestCase
  │                                          └── ...
  │
  ├── SystemRole (N) ── SystemPermission (N)
  ├── Department (树形)
  └── Team
```

### 6.3 数据库配置

**配置文件**: [server/src/config/database.ts](file:///d:/桌面/trae项目/项目管理器/server/src/config/database.ts)

- **连接池大小**: 25 (默认 num_cpus\*2+1 = 45，调小以降低竞争)
- **连接等待超时**: 10 秒
- **连接预热**: 启动时执行 5 个并发查询预热连接池，解决首次请求 P99 延迟过高问题

---

## 7. 核心业务模块

### 7.1 认证与权限系统

#### 认证流程

```
用户提交登录信息
      │
      ▼
  验证用户密码 (bcryptjs)
      │
      ├── 失败 → 返回 401 错误
      │
      ▼ 成功
  生成 JWT Token (7天有效期)
      │
      ▼
  返回 token + 用户信息
      │
      ▼
  前端存储到 localStorage
  更新 Socket.IO 连接
  获取完整用户信息
```

#### 权限体系

采用 **双层权限** 架构：

1. **系统级权限**: 基于系统角色 (admin, manager, developer 等)
2. **项目级权限**: 基于项目成员角色 (项目经理、开发人员等)

权限粒度：`模块:动作`，例如 `Project:create`, `Task:update`, `Requirement:delete`

### 7.2 工作流系统

每个项目可以有自定义工作流，支持：

- 自定义状态和颜色
- 状态转换规则
- 默认工作流自动创建

**状态转换校验逻辑** ([server/src/routes/tasks.ts](file:///d:/桌面/trae项目/项目管理器/server/src/routes/tasks.ts#L22-L81)):

1. 确保项目有默认工作流
2. 查找目标状态是否存在
3. 检查是否有从当前状态到目标状态的转换规则
4. 无工作流时回退到系统默认状态白名单

### 7.3 自动化规则引擎

**核心文件**: [server/src/services/automationEngine.ts](file:///d:/桌面/trae项目/项目管理器/server/src/services/automationEngine.ts)

#### 架构

```
触发器事件 (如 task.created, task.updated)
        │
        ▼
  查找匹配的自动化规则 (按 projectId + triggerEvent)
        │
        ▼
  评估触发条件 (支持 AND/OR 嵌套)
        │
        ├── 不满足 → 跳过
        │
        ▼ 满足
  执行动作
        │
        ▼
  记录执行日志 (成功/失败/耗时)
```

#### 支持的触发事件

- 任务创建、更新、删除、状态变更、分配
- 需求创建、更新、状态变更
- 缺陷创建、更新
- 等等

#### 支持的条件运算符

| 运算符     | 描述     |
| ---------- | -------- |
| `eq`       | 等于     |
| `neq`      | 不等于   |
| `contains` | 包含     |
| `gt`       | 大于     |
| `lt`       | 小于     |
| `in`       | 在数组中 |

#### 支持的动作类型

| 动作                | 描述         |
| ------------------- | ------------ |
| `update_field`      | 更新实体字段 |
| `add_tag`           | 添加标签     |
| `send_notification` | 发送通知     |
| `assign_user`       | 分配用户     |
| `change_status`     | 变更状态     |

### 7.4 通知系统

#### 通知特性

- **实时推送**: 通过 Socket.IO 实时推送
- **通知分组**: 相同类型的通知聚合显示
- **免打扰**: 支持对特定通知组设置免打扰
- **多渠道**: 站内通知 + 邮件通知
- **通知偏好**: 用户可配置哪些事件推送通知

#### 通知类型

- 任务分配、状态变更、评论
- 需求评审、状态变更
- 缺陷分配、状态变更
- 审批请求、审批结果
- @提及通知
- 系统通知

### 7.5 方案管理模块

#### 核心功能

1. **思维导图编辑器**: 基于 Markmap，支持方案初期头脑风暴
2. **流程图编辑器**: 基于 React Flow + Dagre + ELK.js，实现步骤规划
3. **方案版本管理**: 版本历史、版本对比
4. **方案评审**: 评审流程、评审意见
5. **方案关联**: 与任务、需求关联
6. **成本估算**: 方案成本预算

#### 技术亮点

- 全屏编辑模式 (无侧边栏干扰)
- 自动布局算法 (Dagre/ELK)
- 思维导图与流程图双向联动
- 与任务管理深度集成

---

## 8. 关键类与函数说明

### 8.1 后端关键函数

#### 认证相关

**`authenticate(req, res, next)`**  
[server/src/middleware/auth.ts](file:///d:/桌面/trae项目/项目管理器/server/src/middleware/auth.ts#L8-L54)  
Express 中间件，验证 JWT 或 API Key，设置 `req.user`。

**`tryApiKeyAuth(req, res, next)`**  
[server/src/middleware/auth.ts](file:///d:/桌面/trae项目/项目管理器/server/src/middleware/auth.ts#L60-L114)  
API Key 认证 fallback，使用 SHA-256 HMAC 快速查找。

#### 审计相关

**`logAudit(params)`**  
[server/src/services/auditService.ts](file:///d:/桌面/trae项目/项目管理器/server/src/services/auditService.ts#L21-L44)  
记录审计日志，写入失败不影响主流程。

**`diffChanges(oldData, newData, excludeFields)`**  
[server/src/services/auditService.ts](file:///d:/桌面/trae项目/项目管理器/server/src/services/auditService.ts#L50-L71)  
比较两个对象的字段差异，返回变更详情。

#### 工作流相关

**`validateStatusTransition(projectId, currentStatus, newStatus)`**  
[server/src/routes/tasks.ts](file:///d:/桌面/trae项目/项目管理器/server/src/routes/tasks.ts#L22-L81)  
校验任务状态转换是否合法，支持自定义工作流和默认状态。

**`detectCycle(prisma, sourceTaskId, targetTaskId)`**  
[server/src/routes/tasks.ts](file:///d:/桌面/trae项目/项目管理器/server/src/routes/tasks.ts#L91-L99)  
BFS 检测任务依赖是否会形成循环。

#### 自动化引擎

**`executeAutomationRules(context)`**  
[server/src/services/automationEngine.ts](file:///d:/桌面/trae项目/项目管理器/server/src/services/automationEngine.ts#L13-L56)  
执行匹配的自动化规则，记录执行日志。

**`evaluateConditions(conditions, context)`**  
[server/src/services/automationEngine.ts](file:///d:/桌面/trae项目/项目管理器/server/src/services/automationEngine.ts#L58-L76)  
递归评估条件表达式，支持 AND/OR 嵌套。

**`executeAction(ruleId, actionType, config, context)`**  
[server/src/services/automationEngine.ts](file:///d:/桌面/trae项目/项目管理器/server/src/services/automationEngine.ts#L78-L100)  
执行具体动作，支持更新字段、添加标签等。

#### 数据库

**`warmupDatabase()`**  
[server/src/config/database.ts](file:///d:/桌面/trae项目/项目管理器/server/src/config/database.ts#L29-L39)  
预热数据库连接池，5个并发查询。

### 8.2 前端关键组件与 Hooks

#### Store

**`useAuthStore`**  
[client/src/stores/authStore.ts](file:///d:/桌面/trae项目/项目管理器/client/src/stores/authStore.ts)  
Zustand store，管理用户认证状态。

**`useThemeStore`**  
[client/src/stores/themeStore.ts](file:///d:/桌面/trae项目/项目管理器/client/src/stores/themeStore.ts)  
Zustand store，管理主题切换。

#### 路由守卫

**`ProtectedRoute`**  
[client/src/App.tsx](file:///d:/桌面/trae项目/项目管理器/client/src/App.tsx#L108-L136)  
路由守卫组件，检查登录状态和角色权限。

#### API 服务

**`api` (Axios 实例)**  
[client/src/services/api.ts](file:///d:/桌面/trae项目/项目管理器/client/src/services/api.ts#L55-L107)  
配置了请求/响应拦截器的 Axios 实例。

---

## 9. 依赖关系图

### 9.1 后端依赖关系

```
Express 应用 (index.ts)
  ├── 配置层 (config/)
  │     ├── env.ts         → dotenv
  │     ├── database.ts    → @prisma/client
  │     └── logger.ts      → pino
  │
  ├── 中间件层 (middleware/)
  │     ├── auth.ts        → jsonwebtoken, prisma
  │     ├── authorize.ts   → @casl/ability
  │     └── errorHandler.ts
  │
  ├── 路由层 (routes/)
  │     └── 60+ 路由文件   → services, prisma, middleware
  │
  └── 服务层 (services/)
        ├── auditService.ts      → prisma
        ├── automationEngine.ts  → prisma
        ├── cacheService.ts      → ioredis
        ├── emailService.ts      → nodemailer
        ├── minioService.ts      → minio
        ├── schedulerService.ts  → node-cron
        ├── socketService.ts     → socket.io
        └── queueService.ts      → bullmq, ioredis
```

### 9.2 前端依赖关系

```
App.tsx
  ├── main.tsx (入口)
  │
  ├── 状态管理 (stores/)
  │     ├── authStore.ts    → api.ts, socket.ts
  │     ├── themeStore.ts
  │     └── tabStore.ts
  │
  ├── 服务层 (services/)
  │     ├── api.ts (axios 基础)
  │     ├── socket.ts (socket.io-client)
  │     └── 各业务模块服务
  │
  ├── 组件层 (components/)
  │     ├── layout/         → stores, services
  │     ├── ui/             → antd
  │     ├── common/         → antd, hooks
  │     ├── composite/      → services, hooks
  │     └── ...
  │
  ├── 页面层 (pages/)
  │     └── 各业务页面      → components, hooks, services
  │
  └── Hooks (hooks/)
        └── 自定义 hooks    → stores, services, react-query
```

---

## 10. 项目运行方式

### 10.1 环境要求

| 依赖       | 最低版本              |
| ---------- | --------------------- |
| Node.js    | >= 18                 |
| PostgreSQL | >= 14                 |
| npm        | 随 Node.js 安装       |
| Redis      | 可选 (用于缓存和队列) |
| MinIO      | 可选 (用于文件存储)   |

### 10.2 本地开发环境搭建

#### 步骤 1: 克隆项目

```bash
git clone <repository-url>
cd 项目管理器
```

#### 步骤 2: 安装依赖

```bash
# 安装根目录依赖 (husky, lint-staged, prettier)
npm install

# 安装前端依赖
cd client
npm install

# 安装后端依赖
cd ../server
npm install
```

#### 步骤 3: 配置环境变量

在 `server` 目录下创建 `.env` 文件：

```env
# 数据库配置
DATABASE_URL=postgresql://postgres:123456@localhost:5432/project_manager

# JWT 配置
JWT_SECRET=your-super-secret-key-change-in-production
JWT_EXPIRES_IN=7d

# API Key 加密密钥
API_KEY_SECRET=your-api-key-secret

# 服务器端口
PORT=3001

# 前端 URL (CORS)
CLIENT_URL=http://localhost:5173

# Redis (可选)
REDIS_URL=redis://localhost:6379

# MinIO (可选)
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=project-files
```

#### 步骤 4: 初始化数据库

```bash
cd server

# 生成 Prisma 客户端
npx prisma generate

# 推送数据库架构
npx prisma db push

# 填充种子数据 (包含测试用户)
npm run db:seed

# 填充权限种子数据
npm run db:seed-permissions
```

#### 步骤 5: 启动开发服务器

```bash
# 终端 1: 启动后端服务 (端口 3001)
cd server
npm run dev

# 终端 2: 启动前端服务 (端口 5173)
cd client
npm run dev
```

#### 步骤 6: 访问应用

- **前端地址**: http://localhost:5173
- **后端 API**: http://localhost:3001
- **API 文档**: http://localhost:3001/api-docs (非生产环境)

### 10.3 默认测试账号

种子数据包含以下测试账号：

| 角色     | 邮箱           | 密码       |
| -------- | -------------- | ---------- |
| 管理员   | admin@pm.com   | admin123   |
| 项目经理 | manager@pm.com | manager123 |
| 开发人员 | dev@pm.com     | dev123     |

### 10.4 Docker 部署

使用 Docker Compose 一键部署：

```bash
docker-compose up -d
```

Docker Compose 会启动以下服务：

- PostgreSQL 数据库
- 后端服务
- 前端服务 (Nginx)
- Redis (可选)
- MinIO (可选)

### 10.5 生产环境构建

```bash
# 构建前端
cd client
npm run build

# 构建后端
cd ../server
npm run build

# 启动后端生产服务
npm start
```

---

## 11. 开发规范与流程

### 11.1 代码规范

项目使用 **ESLint** + **Prettier** 进行代码规范检查。

#### 常用命令

```bash
# 检查代码规范 (前后端)
npm run lint

# 自动修复代码规范问题
# 后端
cd server && npm run lint:fix
# 前端
cd client && npm run lint:fix

# 格式化代码
npm run format
```

### 11.2 Git 提交规范

使用 **Husky** + **lint-staged** 实现提交前代码检查：

- **pre-commit hook**: 对暂存文件运行 ESLint --fix 和 Prettier
- 提交的代码必须通过代码规范检查

### 11.3 分支策略

建议采用 Git Flow 或 GitHub Flow 工作流。

### 11.4 CI/CD

GitHub Actions 工作流配置在 `.github/workflows/` 目录：

| 工作流      | 文件                    | 功能                         |
| ----------- | ----------------------- | ---------------------------- |
| CI          | `ci.yml`                | 持续集成，运行测试和代码检查 |
| Docker 发布 | `docker-publish.yml`    | 构建和发布 Docker 镜像       |
| 依赖审查    | `dependency-review.yml` | 依赖安全审查                 |

---

## 12. 测试体系

### 12.1 后端测试

**测试框架**: Jest + Supertest

#### 测试类型

| 类型         | 目录                      | 描述                  |
| ------------ | ------------------------- | --------------------- |
| 单元测试     | `src/__tests__/`          | 中间件、服务单元测试  |
| 路由测试     | `src/__tests__/routes/`   | API 端点集成测试      |
| API 冒烟测试 | `src/test/api-smoke/`     | 全量 API 端点冒烟测试 |
| 安全测试     | `src/__tests__/security/` | 安全性测试            |

#### 运行测试

```bash
cd server

# 运行所有测试
npm test

# 监听模式
npm run test:watch

# 覆盖率报告
npm run test:coverage

# API 冒烟测试
npm run test:smoke
```

#### API 冒烟测试框架

自定义的 API 冒烟测试系统，特点：

- 自动注册和发现 API 端点
- 支持动态 ID 解析 (从列表接口获取详情 ID)
- 支持跳过破坏性测试
- 生成详细的 JSON 测试报告
- 统计通过率、响应时间、P50/P95/P99 延迟

测试环境变量：

- `API_SMOKE_BASE_URL`: API 基础 URL (默认 `http://localhost:3001`)
- `API_SMOKE_TIMEOUT`: 请求超时 (默认 10000ms)
- `API_SMOKE_TEST_EMAIL`: 测试账号邮箱
- `API_SMOKE_TEST_PASSWORD`: 测试账号密码
- `API_SMOKE_SKIP_DESTRUCTIVE`: 是否跳过破坏性测试
- `API_SMOKE_VERBOSE`: 是否输出详细日志

### 12.2 前端测试

**测试框架**: Vitest + Testing Library

#### 测试类型

| 类型       | 目录                        | 描述               |
| ---------- | --------------------------- | ------------------ |
| 组件测试   | `src/__tests__/components/` | React 组件测试     |
| Hooks 测试 | `src/__tests__/hooks/`      | 自定义 Hooks 测试  |
| 页面测试   | `src/__tests__/pages/`      | 页面组件测试       |
| Store 测试 | `src/__tests__/stores/`     | Zustand store 测试 |

#### 运行测试

```bash
cd client

# 运行所有测试
npm test

# 监听模式
npm run test:watch

# 覆盖率报告
npm run test:coverage
```

---

## 附录

### A. 环境变量参考

| 变量名             | 默认值                  | 说明                     |
| ------------------ | ----------------------- | ------------------------ |
| `PORT`             | `3001`                  | 后端服务端口             |
| `DATABASE_URL`     | -                       | PostgreSQL 连接字符串    |
| `JWT_SECRET`       | -                       | JWT 签名密钥 (必填)      |
| `JWT_EXPIRES_IN`   | `7d`                    | JWT 有效期               |
| `API_KEY_SECRET`   | -                       | API Key HMAC 密钥 (必填) |
| `CLIENT_URL`       | `http://localhost:3000` | 前端 URL (CORS)          |
| `REDIS_URL`        | -                       | Redis 连接 URL           |
| `MINIO_ENDPOINT`   | `localhost`             | MinIO 端点               |
| `MINIO_PORT`       | `9000`                  | MinIO 端口               |
| `MINIO_ACCESS_KEY` | `minioadmin`            | MinIO 访问密钥           |
| `MINIO_SECRET_KEY` | `minioadmin`            | MinIO 密钥               |
| `MINIO_BUCKET`     | `project-files`         | MinIO 存储桶             |
| `SMTP_HOST`        | -                       | SMTP 服务器地址          |
| `SMTP_PORT`        | -                       | SMTP 端口                |
| `SMTP_USER`        | -                       | SMTP 用户名              |
| `SMTP_PASS`        | -                       | SMTP 密码                |

### B. 常见问题

**Q: 首次启动后端很慢？**  
A: 系统会自动预热数据库连接池，5个并发查询，正常情况下 1-2 秒完成。

**Q: MinIO 连接失败会影响使用吗？**  
A: 不会。MinIO 初始化失败时，系统会自动降级到本地文件存储 (`server/uploads/` 目录)。

**Q: 如何重置数据库？**  
A:

```bash
cd server
npx prisma migrate reset
npm run db:seed
npm run db:seed-permissions
```

**Q: 如何查看数据库内容？**  
A:

```bash
cd server
npx prisma studio
```

然后访问 http://localhost:5555

---

_文档生成时间: 2026-06-23_  
_项目版本: 1.0.0_
