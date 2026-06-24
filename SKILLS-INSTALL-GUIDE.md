# Trae Skills 安装指南

本项目需要安装以下高star的skills来增强开发体验。

## 高Star Skills 列表

### 1. Prompt Optimizer (156.2k+ stars)

**仓库**: `affaan-m/everything-claude-code`  
**功能**: 分析模糊的提示词，找出缺失的上下文，并重新编写为更清晰、可直接粘贴使用的优化提示词。

**安装命令**:

```bash
npx skills add affaan-m/everything-claude-code --skill prompt-optimizer
```

**使用场景**:

- 用户说"优化这个prompt"、"改进我的prompt"、"重写这个prompt"
- 用户需要帮助编写更好的提示词
- 中文支持：优化prompt、改进prompt、怎么写prompt、帮我优化这个指令

---

### 2. Daymade Prompt Optimizer (861+ installs)

**仓库**: `daymade/claude-code-skills`  
**功能**: 使用EARS（Easy Approach to Requirements Syntax）将模糊的提示词优化为精确、可操作的规范。

**安装命令**:

```bash
npx skills add https://github.com/daymade/claude-code-skills --skill prompt-optimizer
```

---

### 3. Letta App Development (13.8k+ stars)

**仓库**: `letta-ai/skills`  
**功能**: 基于Letta API构建应用，支持创建具有记忆功能的持久化AI代理。

**安装命令**:

```bash
npx skills add https://github.com/letta-ai/skills --skill letta-app-development
```

**其他可用的Letta Skills**:

- `letta-api-client`: Letta API客户端开发
- `letta-development-guide`: Letta开发指南
- `extracting-pdf-text`: PDF文本提取
- `video-processing`: 视频处理
- `google-workspace`: Google Workspace集成

**安装其他Letta Skills**:

```bash
npx skills add https://github.com/letta-ai/skills --skill letta-api-client
npx skills add https://github.com/letta-ai/skills --skill letta-development-guide
```

---

## 常用 Skills 命令

### 安装 Skill

```bash
npx skills add <repository> --skill <skill-name>
```

### 全局安装

```bash
npx skills add <repository> --skill <skill-name> --global
```

### 查看已安装的 Skills

```bash
npx skills ls
```

### 更新所有 Skills

```bash
npx skills update
```

### 移除 Skill

```bash
npx skills remove <skill-name>
```

---

## Skill 工作原理

Agent Skills 通过三层渐进式披露机制工作：

1. **技能发现**: AI先读取所有技能的元数据（name和description）
2. **加载核心指令**: 读取SKILL.md正文内容获取详细指导
3. **加载资源文件**: 按需读取额外文件（如脚本、示例）

---

## 注意事项

- 如果遇到网络连接问题，请确保能够访问GitHub
- 可以使用代理或VPN来解决GitHub访问问题
- Skills会被安装到项目的 `.agents/` 和 `.trae/` 目录中
- 全局安装的Skills会存储在用户目录下

---

## 推荐的其他高Star Skills

### 代码审查专家

```bash
npx skills add https://github.com/sanyuan0704/code-review-expert
```

### 技能创建工具

```bash
npx skills add anthropics/skills --skill skill-creator
```

更多技能可以访问: https://skills.sh
