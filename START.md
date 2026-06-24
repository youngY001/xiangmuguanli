# 项目管理器 - 启动指南

## 📋 目录

- [项目概述](#项目概述)
- [技术栈](#技术栈)
- [启动方式](#启动方式)
  - [方式一：Docker Compose 一键启动（推荐）](#方式一docker-compose-一键启动推荐)
  - [方式二：手动启动](#方式二手动启动)
- [环境要求](#环境要求)
- [常见问题](#常见问题)

---

## 项目概述

这是一个功能完整的项目管理系统，包含需求管理、任务排期、甘特图、工作流等功能。

---

## 技术栈

**前端**

- React 19 + TypeScript
- Vite
- Ant Design 6
- Zustand（状态管理）
- TanStack Query（服务端状态）

**后端**

- Node.js + Express + TypeScript
- Prisma ORM
- PostgreSQL
- Socket.IO（实时通信）

**基础设施**

- MinIO（文件存储）
- Docker + Docker Compose

---

## 启动方式

### 方式一：Docker Compose 一键启动（推荐）

这是最简单的方式，会自动启动所有依赖服务。

#### 前置要求

- Docker Desktop 已安装并运行

#### 启动步骤

1. **进入项目根目录**

```bash
cd d:\桌面\trae项目\项目管理器
```

2. **启动所有服务**

```bash
docker-compose up -d
```

3. **等待服务启动完成**
   - 首次启动会自动构建镜像，需要 3-5 分钟
   - 后续启动约 30-60 秒

4. **访问应用**
   - 前端：http://localhost
   - 后端 API：http://localhost:3002
   - API 文档：http://localhost:3002/api-docs
   - MinIO 控制台：http://localhost:9001（账号：minioadmin / minioadmin）

5. **停止服务**

```bash
docker-compose down
```

6. **停止并删除数据卷（慎用）**

```bash
docker-compose down -v
```

---

### 方式二：手动启动

如果没有 Docker，可以手动启动各个服务。

#### 前置要求

- Node.js 18+
- PostgreSQL 16+
- MinIO（可选，文件上传功能需要）

#### 步骤 1：安装依赖

```bash
# 进入项目根目录
cd d:\桌面\trae项目\项目管理器

# 安装根目录依赖
npm install

# 安装服务器依赖
cd server
npm install

# 安装客户端依赖
cd ../client
npm install --legacy-peer-deps
```

#### 步骤 2：配置数据库

确保 PostgreSQL 已启动，然后编辑 [server/.env](file:///d:\桌面\trae项目\项目管理器\server.env) 文件：

```env
# 数据库连接
DATABASE_URL=postgresql://postgres:你的密码@localhost:5432/project_manager?schema=public

# JWT 密钥（生产环境请修改）
JWT_SECRET=your-super-secret-key-change-in-production
JWT_EXPIRES_IN=7d

# 服务器端口
PORT=3003

# 前端地址
CLIENT_URL=http://localhost:3000

# MinIO 配置（可选）
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=project-files
```

#### 步骤 3：初始化数据库

```bash
cd server

# 运行数据库迁移
npm run db:migrate

# （可选）生成种子数据
# npm run db:seed
```

#### 步骤 4：启动后端服务

```bash
cd server

# 开发模式启动（支持热重载）
npm run dev
```

后端服务将在 http://localhost:3003 启动

#### 步骤 5：启动前端服务

打开新的终端窗口：

```bash
cd client

# 开发模式启动（支持热重载）
npm run dev
```

前端服务将在 http://localhost:3000 启动

#### 步骤 6：访问应用

- 前端：http://localhost:3000
- 后端 API：http://localhost:3003
- API 文档：http://localhost:3003/api-docs

---

## 环境要求

### 必需

- **Node.js**: 18.0.0 或更高版本
- **PostgreSQL**: 16.0 或更高版本

### 可选

- **Docker Desktop**: 用于一键启动所有服务
- **MinIO**: 用于文件上传功能
- **SMTP 服务器**: 用于邮件通知功能

---

## 常见问题

### Q: Docker 命令找不到怎么办？

A: 请先安装 Docker Desktop 并确保它正在运行。Windows 用户可以从 https://www.docker.com/products/docker-desktop 下载。

### Q: 数据库连接失败怎么办？

A: 请检查：

1. PostgreSQL 服务是否已启动
2. [server/.env](file:///d:\桌面\trae项目\项目管理器\server.env) 中的数据库连接字符串是否正确
3. 数据库用户名和密码是否正确
4. 数据库 "project_manager" 是否已创建

### Q: 端口被占用怎么办？

A: 可以修改以下配置：

- 客户端端口：修改 [client/vite.config.ts](file:///d:\桌面\trae项目\项目管理器\client\vite.config.ts)
- 服务器端口：修改 [server/.env](file:///d:\桌面\trae项目\项目管理器\server.env) 中的 PORT
- Docker 端口：修改 [docker-compose.yml](file:///d:\桌面\trae项目\项目管理器\docker-compose.yml)

### Q: 文件上传功能不可用？

A: 文件上传需要 MinIO 服务。如果没有 MinIO，其他核心功能仍然可用。

- 使用 Docker 方式启动会自动包含 MinIO
- 手动启动时需要单独安装和配置 MinIO

### Q: 如何查看服务日志？

**Docker 方式：**

```bash
# 查看所有服务日志
docker-compose logs -f

# 查看特定服务日志
docker-compose logs -f server
docker-compose logs -f client
```

**手动方式：**

- 服务日志会直接输出在对应的终端窗口中

### Q: 如何重置数据库？

**Docker 方式：**

```bash
# 停止服务并删除数据卷
docker-compose down -v

# 重新启动
docker-compose up -d
```

**手动方式：**

```bash
cd server

# 删除数据库（需手动在 PostgreSQL 中执行）
# DROP DATABASE project_manager;
# CREATE DATABASE project_manager;

# 重新运行迁移
npm run db:migrate
```

---

## 开发常用命令

### 根目录

```bash
npm run lint      # 运行代码检查
npm run format    # 格式化代码
npm run test      # 运行所有测试
```

### 服务器

```bash
cd server
npm run dev       # 开发模式启动
npm run build     # 构建生产版本
npm run start     # 生产模式启动
npm run test      # 运行测试
npm run db:studio # 打开 Prisma Studio（数据库管理界面）
```

### 客户端

```bash
cd client
npm run dev       # 开发模式启动
npm run build     # 构建生产版本
npm run preview   # 预览生产构建
npm run test      # 运行测试
npm run lint      # 代码检查
npm run lint:fix  # 自动修复代码问题
```

---

## 联系方式

如有问题，请查看项目文档或联系开发团队。

---

**最后更新：2026-05-22**
