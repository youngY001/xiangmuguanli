import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as d3 from 'd3';

const LAYERS: Record<string, { label: string; color: string; icon: string }> = {
  core: { label: '核心业务', color: '#7eb8ff', icon: '💎' },
  task: { label: '任务关联', color: '#4ecca3', icon: '📋' },
  workflow: { label: '工作流', color: '#ab82ff', icon: '🔄' },
  collab: { label: '协作沟通', color: '#ff9f43', icon: '💬' },
  audit: { label: '审计通知', color: '#ff6b6b', icon: '🔔' },
  budget: { label: '预算成本', color: '#ffd93d', icon: '💰' },
  quality: { label: '质量管理', color: '#6bcb77', icon: '🛡️' },
  org: { label: '组织架构', color: '#ee6c9a', icon: '🏢' },
  system: { label: '系统管理', color: '#8b9dc3', icon: '⚙️' },
  daily: { label: '日报OKR', color: '#c49bff', icon: '📊' },
  auxiliary: { label: '辅助功能', color: '#6a8caf', icon: '🔧' },
};

interface FieldItem {
  n: string;
  t: string;
  pk?: number;
  fk?: number;
  uq?: number;
  ix?: number;
  sd?: number;
}

interface TableItem {
  id: string;
  label: string;
  layer: string;
  fields: number;
  indexes: number;
  fk: number;
  softDel: boolean;
  desc: string;
  fieldList: FieldItem[];
  indexList: string[];
  queryFiles: number;
  queryCount: number;
}

interface LinkItem {
  source: string;
  target: string;
  type: string;
  cascade: string;
  label: string;
}

const tables: TableItem[] = [
  { id:'users', label:'User', layer:'core', fields:12, indexes:4, fk:3, softDel:false,
    desc:'用户表 - 系统核心，关联几乎所有业务模块',
    fieldList:[
      {n:'id',t:'UUID',pk:1},{n:'email',t:'String?',uq:1},{n:'employeeId',t:'String?',uq:1},
      {n:'username',t:'String',uq:1},{n:'password',t:'String'},{n:'avatar',t:'String?'},
      {n:'role',t:'String'},{n:'isActive',t:'Boolean'},{n:'notificationPreferences',t:'Json?'},
      {n:'departmentId',t:'String?',fk:1},{n:'teamId',t:'String?',fk:1},{n:'createdAt/updatedAt',t:'DateTime'}
    ],
    indexList:['email (unique)','employeeId (unique)','username (unique)'],
    queryFiles:8, queryCount:22
  },
  { id:'projects', label:'Project', layer:'core', fields:10, indexes:0, fk:0, softDel:true,
    desc:'项目表 - 顶级实体，所有业务数据的归属',
    fieldList:[
      {n:'id',t:'UUID',pk:1},{n:'name',t:'String'},{n:'description',t:'String?'},
      {n:'status',t:'String'},{n:'startDate',t:'DateTime?'},{n:'endDate',t:'DateTime?'},
      {n:'integrationConfig',t:'Json?'},{n:'deletedAt',t:'DateTime?',sd:1},{n:'createdAt/updatedAt',t:'DateTime'}
    ],
    indexList:[], queryFiles:10, queryCount:32
  },
  { id:'tasks', label:'Task', layer:'core', fields:17, indexes:5, fk:5, softDel:true,
    desc:'任务表 - 系统最核心的表，查询频次最高',
    fieldList:[
      {n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'requirementId',t:'String?',fk:1},
      {n:'title',t:'String'},{n:'description',t:'String?'},{n:'descriptionHtml',t:'String?'},
      {n:'priority',t:'String'},{n:'status',t:'String',ix:1},{n:'startDate/endDate',t:'DateTime?'},
      {n:'estimatedHours/actualHours',t:'Float?'},{n:'progress',t:'Int'},{n:'storyPoints',t:'Int?'},
      {n:'parentId',t:'String?',fk:1},{n:'sprintId',t:'String?',fk:1},{n:'milestoneId',t:'String?',fk:1},
      {n:'deletedAt',t:'DateTime?',sd:1},{n:'createdAt/updatedAt',t:'DateTime'}
    ],
    indexList:['[projectId, deletedAt]','[status]','[sprintId]','[milestoneId]','[parentId]'],
    queryFiles:14, queryCount:48
  },
  { id:'requirements', label:'Requirement', layer:'core', fields:15, indexes:2, fk:4, softDel:true,
    desc:'需求表 - 需求管理核心',
    fieldList:[
      {n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'epicId',t:'String?',fk:1},
      {n:'title',t:'String'},{n:'description',t:'String?'},{n:'priority',t:'String'},
      {n:'status',t:'String',ix:1},{n:'storyPoints',t:'Int?'},{n:'creatorId',t:'String',fk:1},
      {n:'reviewerId',t:'String?',fk:1},{n:'reviewNote',t:'String?'},{n:'reviewLevel',t:'Int'},
      {n:'sortOrder',t:'Int'},{n:'tags',t:'String[]'},{n:'deletedAt',t:'DateTime?',sd:1}
    ],
    indexList:['[projectId, deletedAt]','[status]'], queryFiles:7, queryCount:28
  },
  { id:'milestones', label:'Milestone', layer:'core', fields:12, indexes:3, fk:1, softDel:true,
    desc:'里程碑表 - 项目关键节点管理',
    fieldList:[
      {n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'name',t:'String'},
      {n:'description',t:'String?'},{n:'dueDate',t:'DateTime?'},{n:'actualStartDate/actualEndDate',t:'DateTime?'},
      {n:'status',t:'String'},{n:'sortOrder',t:'Int'},{n:'progress',t:'Int'},
      {n:'priority',t:'String'},{n:'tags',t:'String[]'},{n:'deletedAt',t:'DateTime?',sd:1}
    ],
    indexList:['[projectId, deletedAt]','[projectId, sortOrder]','[projectId, priority]'],
    queryFiles:6, queryCount:22
  },
  { id:'sprints', label:'Sprint', layer:'core', fields:10, indexes:1, fk:1, softDel:true,
    desc:'迭代周期表 - 敏捷Sprint管理',
    fieldList:[
      {n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'name',t:'String'},
      {n:'goal',t:'String?'},{n:'startDate/endDate',t:'DateTime?'},{n:'status',t:'String'},
      {n:'sortOrder',t:'Int'},{n:'deletedAt',t:'DateTime?',sd:1},{n:'createdAt/updatedAt',t:'DateTime'}
    ],
    indexList:['[projectId, deletedAt]'], queryFiles:5, queryCount:16
  },
  { id:'epics', label:'Epic', layer:'core', fields:11, indexes:1, fk:1, softDel:true,
    desc:'史诗表 - 大需求分组',
    fieldList:[
      {n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'title',t:'String'},
      {n:'description',t:'String?'},{n:'color',t:'String?'},{n:'status',t:'String'},
      {n:'startDate/endDate',t:'DateTime?'},{n:'sortOrder',t:'Int'},{n:'deletedAt',t:'DateTime?',sd:1}
    ],
    indexList:['[projectId, deletedAt]'], queryFiles:3, queryCount:14
  },
  { id:'task_assignees', label:'TaskAssignee', layer:'task', fields:3, indexes:2, fk:2, softDel:false,
    desc:'任务执行人 - 多对多关联',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'taskId',t:'String',fk:1},{n:'userId',t:'String',fk:1}],
    indexList:['[taskId, userId] unique','[userId]'], queryFiles:3, queryCount:8
  },
  { id:'task_dependencies', label:'TaskDependency', layer:'task', fields:3, indexes:1, fk:2, softDel:false,
    desc:'任务依赖关系',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'sourceTaskId',t:'String',fk:1},{n:'targetTaskId',t:'String',fk:1},{n:'type',t:'String'}],
    indexList:['[sourceTaskId, targetTaskId] unique'], queryFiles:2, queryCount:4
  },
  { id:'task_comments', label:'TaskComment', layer:'task', fields:4, indexes:1, fk:2, softDel:false,
    desc:'任务评论',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'taskId',t:'String',fk:1},{n:'userId',t:'String',fk:1},{n:'content',t:'String'}],
    indexList:['[taskId]'], queryFiles:1, queryCount:2
  },
  { id:'tags', label:'Tag', layer:'task', fields:4, indexes:1, fk:1, softDel:false,
    desc:'项目标签',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'name',t:'String'},{n:'color',t:'String'}],
    indexList:['[projectId, name] unique'], queryFiles:2, queryCount:6
  },
  { id:'task_tags', label:'TaskTag', layer:'task', fields:2, indexes:1, fk:2, softDel:false,
    desc:'任务-标签多对多',
    fieldList:[{n:'taskId',t:'String',fk:1},{n:'tagId',t:'String',fk:1}],
    indexList:['[taskId, tagId] PK'], queryFiles:1, queryCount:4
  },
  { id:'milestone_dependencies', label:'MilestoneDep', layer:'task', fields:2, indexes:1, fk:2, softDel:false,
    desc:'里程碑依赖关系',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'predecessorId',t:'String',fk:1},{n:'successorId',t:'String',fk:1}],
    indexList:['[predecessorId, successorId] unique'], queryFiles:1, queryCount:4
  },
  { id:'workflows', label:'Workflow', layer:'workflow', fields:6, indexes:0, fk:1, softDel:false,
    desc:'工作流定义',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'name',t:'String'},{n:'entityType',t:'String'},{n:'isDefault',t:'Boolean'}],
    indexList:[], queryFiles:2, queryCount:8
  },
  { id:'workflow_states', label:'WorkflowState', layer:'workflow', fields:4, indexes:0, fk:1, softDel:false,
    desc:'工作流状态',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'workflowId',t:'String',fk:1},{n:'name',t:'String'},{n:'color',t:'String'},{n:'sortOrder',t:'Int'}],
    indexList:[], queryFiles:1, queryCount:4
  },
  { id:'workflow_transitions', label:'WorkflowTransition', layer:'workflow', fields:4, indexes:0, fk:3, softDel:false,
    desc:'工作流状态转换规则',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'workflowId',t:'String',fk:1},{n:'fromStateId',t:'String',fk:1},{n:'toStateId',t:'String',fk:1},{n:'name',t:'String?'}],
    indexList:[], queryFiles:1, queryCount:4
  },
  { id:'discussions', label:'Discussion', layer:'collab', fields:10, indexes:2, fk:2, softDel:true,
    desc:'项目讨论',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'title',t:'String'},{n:'content',t:'Text'},{n:'category',t:'String'},{n:'isPinned/isResolved',t:'Boolean'},{n:'viewCount',t:'Int'},{n:'createdById',t:'String',fk:1},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:['[projectId, deletedAt]','[projectId, category]'], queryFiles:3, queryCount:14
  },
  { id:'discussion_replies', label:'DiscussionReply', layer:'collab', fields:6, indexes:1, fk:2, softDel:true,
    desc:'讨论回复',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'discussionId',t:'String',fk:1},{n:'userId',t:'String',fk:1},{n:'content',t:'Text'},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:['[discussionId, deletedAt]'], queryFiles:1, queryCount:3
  },
  { id:'wiki_pages', label:'WikiPage', layer:'collab', fields:12, indexes:3, fk:4, softDel:true,
    desc:'项目Wiki页面',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'title',t:'String'},{n:'content/contentHtml',t:'Text'},{n:'parentId',t:'String?',fk:1},{n:'sortOrder/viewCount',t:'Int'},{n:'isPinned',t:'Boolean'},{n:'createdById/updatedById',t:'String',fk:1},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:['[projectId, deletedAt]','[parentId]','[projectId, title]'], queryFiles:3, queryCount:10
  },
  { id:'wiki_versions', label:'WikiVersion', layer:'collab', fields:6, indexes:1, fk:2, softDel:false,
    desc:'Wiki版本历史',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'pageId',t:'String',fk:1},{n:'title/content',t:'Text'},{n:'version',t:'Int'},{n:'createdById',t:'String',fk:1}],
    indexList:['[pageId, version]'], queryFiles:1, queryCount:3
  },
  { id:'audit_logs', label:'AuditLog', layer:'audit', fields:9, indexes:3, fk:2, softDel:false,
    desc:'审计日志 - 增长极快，需归档策略',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'action',t:'String'},{n:'entityType/entityId',t:'String'},{n:'entityName',t:'String?'},{n:'projectId',t:'String?',fk:1},{n:'changes',t:'Json?'},{n:'ipAddress/userAgent',t:'String?'}],
    indexList:['[entityType, entityId]','[projectId]','[createdAt]'], queryFiles:4, queryCount:10
  },
  { id:'approval_records', label:'ApprovalRecord', layer:'audit', fields:11, indexes:4, fk:2, softDel:false,
    desc:'审批记录',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'entityType/entityId',t:'String'},{n:'entityName',t:'String?'},{n:'projectId',t:'String?'},{n:'result',t:'String'},{n:'reviewNote',t:'String?'},{n:'approverId',t:'String',fk:1},{n:'modifiedBy',t:'String?',fk:1},{n:'modifiedFrom/modifiedAt/modifyNote',t:'String?/DateTime?'}],
    indexList:['[entityType, entityId]','[projectId]','[approverId]','[createdAt]'], queryFiles:3, queryCount:8
  },
  { id:'notifications', label:'Notification', layer:'audit', fields:7, indexes:2, fk:1, softDel:false,
    desc:'通知 - 增长极快，需归档策略',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'title/content',t:'String'},{n:'type',t:'String'},{n:'isRead',t:'Boolean'},{n:'link',t:'String?'}],
    indexList:['[userId, isRead]','[userId, createdAt]'], queryFiles:5, queryCount:12
  },
  { id:'budgets', label:'Budget', layer:'budget', fields:7, indexes:1, fk:1, softDel:false,
    desc:'项目预算',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'totalBudget',t:'Float'},{n:'laborRate',t:'Float?'},{n:'name/description',t:'String?'}],
    indexList:['[projectId]'], queryFiles:1, queryCount:6
  },
  { id:'budget_categories', label:'BudgetCategory', layer:'budget', fields:6, indexes:1, fk:1, softDel:false,
    desc:'预算分类',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'budgetId',t:'String',fk:1},{n:'name',t:'String'},{n:'color',t:'String'},{n:'sortOrder',t:'Int'}],
    indexList:['[budgetId, name] unique'], queryFiles:1, queryCount:3
  },
  { id:'cost_entries', label:'CostEntry', layer:'budget', fields:12, indexes:3, fk:4, softDel:true,
    desc:'成本条目',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'budgetId',t:'String',fk:1},{n:'category',t:'String'},{n:'categoryId',t:'String?',fk:1},{n:'description',t:'String'},{n:'amount',t:'Float'},{n:'date',t:'DateTime'},{n:'timeEntryId',t:'String?',fk:1},{n:'createdById',t:'String',fk:1},{n:'isRecurring',t:'Boolean'},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:['[budgetId]','[budgetId, category]','[categoryId]'], queryFiles:2, queryCount:12
  },
  { id:'risks', label:'Risk', layer:'quality', fields:10, indexes:2, fk:2, softDel:false,
    desc:'风险管理',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'title',t:'String'},{n:'probability/impact/riskLevel',t:'String'},{n:'status',t:'String',ix:1},{n:'mitigation',t:'String?'},{n:'ownerId',t:'String',fk:1}],
    indexList:['[projectId]','[status]'], queryFiles:1, queryCount:8
  },
  { id:'defects', label:'Defect', layer:'quality', fields:12, indexes:3, fk:5, softDel:false,
    desc:'缺陷/Bug管理',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'title',t:'String'},{n:'severity',t:'String',ix:1},{n:'status',t:'String',ix:1},{n:'requirementId',t:'String?',fk:1},{n:'taskId',t:'String?',fk:1},{n:'assignedToId',t:'String?',fk:1},{n:'reportedById',t:'String',fk:1}],
    indexList:['[projectId]','[status]','[severity]'], queryFiles:1, queryCount:5
  },
  { id:'releases', label:'Release', layer:'quality', fields:9, indexes:2, fk:3, softDel:false,
    desc:'发布管理',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'version',t:'String'},{n:'name',t:'String'},{n:'status',t:'String',ix:1},{n:'releaseDate',t:'DateTime?'},{n:'notes',t:'Text?'},{n:'sprintId',t:'String?',fk:1},{n:'createdById',t:'String',fk:1}],
    indexList:['[projectId]','[status]'], queryFiles:1, queryCount:5
  },
  { id:'test_plans', label:'TestPlan', layer:'quality', fields:8, indexes:1, fk:3, softDel:false,
    desc:'测试计划',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'name',t:'String'},{n:'status',t:'String'},{n:'sprintId',t:'String?',fk:1},{n:'createdById',t:'String',fk:1}],
    indexList:['[projectId]'], queryFiles:1, queryCount:6
  },
  { id:'test_cases', label:'TestCase', layer:'quality', fields:12, indexes:2, fk:5, softDel:false,
    desc:'测试用例',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'testPlanId',t:'String?',fk:1},{n:'title',t:'String'},{n:'type/priority/status',t:'String'},{n:'requirementId',t:'String?',fk:1},{n:'taskId',t:'String?',fk:1},{n:'createdById',t:'String',fk:1}],
    indexList:['[projectId]','[testPlanId]'], queryFiles:1, queryCount:4
  },
  { id:'test_executions', label:'TestExecution', layer:'quality', fields:7, indexes:3, fk:3, softDel:false,
    desc:'测试执行记录',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'testCaseId',t:'String',fk:1},{n:'testPlanId',t:'String',fk:1},{n:'executedById',t:'String',fk:1},{n:'status',t:'String',ix:1},{n:'actualResult',t:'Text?'}],
    indexList:['[testCaseId]','[testPlanId]','[status]'], queryFiles:1, queryCount:5
  },
  { id:'departments', label:'Department', layer:'org', fields:7, indexes:0, fk:2, softDel:false,
    desc:'部门 - 支持层级结构',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'name',t:'String'},{n:'description',t:'String?'},{n:'parentId',t:'String?',fk:1},{n:'managerId',t:'String?',fk:1},{n:'sortOrder',t:'Int'}],
    indexList:[], queryFiles:1, queryCount:5
  },
  { id:'teams', label:'Team', layer:'org', fields:5, indexes:0, fk:2, softDel:false,
    desc:'团队',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'name',t:'String'},{n:'description',t:'String?'},{n:'departmentId',t:'String?',fk:1},{n:'leaderId',t:'String?',fk:1}],
    indexList:[], queryFiles:1, queryCount:5
  },
  { id:'project_members', label:'ProjectMember', layer:'org', fields:4, indexes:2, fk:2, softDel:false,
    desc:'项目成员',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'userId',t:'String',fk:1},{n:'role',t:'String'}],
    indexList:['[projectId, userId] unique','[userId]'], queryFiles:3, queryCount:6
  },
  { id:'system_permissions', label:'SystemPermission', layer:'system', fields:5, indexes:1, fk:0, softDel:false,
    desc:'系统权限定义',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'module',t:'Enum'},{n:'action',t:'String'},{n:'name',t:'String'},{n:'description',t:'String?'}],
    indexList:['[module, action] unique'], queryFiles:1, queryCount:2
  },
  { id:'system_roles', label:'SystemRole', layer:'system', fields:5, indexes:1, fk:0, softDel:false,
    desc:'系统级角色',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'name',t:'String',uq:1},{n:'description',t:'String?'},{n:'isSystem',t:'Boolean'}],
    indexList:['[name] unique'], queryFiles:1, queryCount:8
  },
  { id:'system_role_permissions', label:'SysRolePerm', layer:'system', fields:3, indexes:1, fk:2, softDel:false,
    desc:'角色-权限关联',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'systemRoleId',t:'String',fk:1},{n:'systemPermissionId',t:'String',fk:1}],
    indexList:['[systemRoleId, systemPermissionId] unique'], queryFiles:1, queryCount:3
  },
  { id:'user_system_roles', label:'UserSystemRole', layer:'system', fields:3, indexes:1, fk:2, softDel:false,
    desc:'用户-系统角色关联',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'systemRoleId',t:'String',fk:1}],
    indexList:['[userId, systemRoleId] unique'], queryFiles:1, queryCount:2
  },
  { id:'system_settings', label:'SystemSettings', layer:'system', fields:4, indexes:1, fk:0, softDel:false,
    desc:'系统配置 KV 存储',
    fieldList:[{n:'key',t:'String',pk:1},{n:'value',t:'Text'},{n:'category',t:'String',ix:1}],
    indexList:['[category]'], queryFiles:6, queryCount:18
  },
  { id:'custom_roles', label:'CustomRole', layer:'system', fields:4, indexes:1, fk:1, softDel:false,
    desc:'项目自定义角色',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'name',t:'String'},{n:'permissions',t:'Json'}],
    indexList:['[projectId, name] unique'], queryFiles:1, queryCount:6
  },
  { id:'member_roles', label:'MemberRole', layer:'system', fields:4, indexes:1, fk:3, softDel:false,
    desc:'成员角色关联',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'projectId',t:'String',fk:1},{n:'customRoleId',t:'String?',fk:1}],
    indexList:['[userId, projectId] unique'], queryFiles:1, queryCount:4
  },
  { id:'daily_reports', label:'DailyReport', layer:'daily', fields:9, indexes:2, fk:1, softDel:true,
    desc:'日报',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'reportDate',t:'DateTime'},{n:'title/summary/risks/notes',t:'Text?'},{n:'status',t:'String',ix:1},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:['[userId, reportDate] unique','[status]'], queryFiles:1, queryCount:8
  },
  { id:'daily_report_items', label:'DailyReportItem', layer:'daily', fields:10, indexes:3, fk:3, softDel:false,
    desc:'日报条目',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'reportId',t:'String',fk:1},{n:'projectId',t:'String',fk:1},{n:'taskId',t:'String?',fk:1},{n:'workType',t:'String'},{n:'workContent',t:'Text'},{n:'workHours',t:'Float?'},{n:'progressDelta',t:'Int?'},{n:'status',t:'String'}],
    indexList:['[reportId]','[taskId]','[projectId]'], queryFiles:1, queryCount:4
  },
  { id:'objectives', label:'Objective', layer:'daily', fields:9, indexes:2, fk:2, softDel:false,
    desc:'OKR 目标',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String?',fk:1},{n:'title',t:'String'},{n:'status',t:'String',ix:1},{n:'progress',t:'Int'},{n:'period',t:'String'},{n:'parentId',t:'String?',fk:1},{n:'ownerId',t:'String'}],
    indexList:['[projectId]','[status]'], queryFiles:1, queryCount:5
  },
  { id:'key_results', label:'KeyResult', layer:'daily', fields:9, indexes:1, fk:1, softDel:false,
    desc:'关键结果',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'objectiveId',t:'String',fk:1},{n:'title',t:'String'},{n:'type',t:'String'},{n:'target/current',t:'Float'},{n:'status',t:'String'},{n:'sortOrder',t:'Int'}],
    indexList:['[objectiveId]'], queryFiles:1, queryCount:2
  },
  { id:'compiled_reports', label:'CompiledReport', layer:'daily', fields:8, indexes:3, fk:2, softDel:true,
    desc:'汇总报告',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'projectId',t:'String?',fk:1},{n:'type',t:'String'},{n:'periodStart/periodEnd',t:'DateTime'},{n:'title',t:'String'},{n:'status',t:'String'},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:['[userId, type]','[projectId, type]','[periodStart, periodEnd]'], queryFiles:1, queryCount:3
  },
  { id:'compiled_report_versions', label:'CompiledRptVer', layer:'daily', fields:5, indexes:1, fk:1, softDel:false,
    desc:'汇总报告版本',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'compiledReportId',t:'String',fk:1},{n:'versionNumber',t:'Int'},{n:'sourceType',t:'String'},{n:'content',t:'Text'}],
    indexList:['[compiledReportId]'], queryFiles:1, queryCount:2
  },
  { id:'time_entries', label:'TimeEntry', layer:'auxiliary', fields:8, indexes:2, fk:3, softDel:false,
    desc:'工时记录',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'taskId',t:'String',fk:1},{n:'userId',t:'String',fk:1},{n:'date',t:'DateTime'},{n:'hours',t:'Float'},{n:'status',t:'String'},{n:'approverId',t:'String?',fk:1}],
    indexList:['[taskId]','[userId]'], queryFiles:4, queryCount:14
  },
  { id:'file_records', label:'FileRecord', layer:'auxiliary', fields:9, indexes:1, fk:3, softDel:true,
    desc:'文件记录',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'taskId',t:'String?',fk:1},{n:'userId',t:'String',fk:1},{n:'fileName/originalName',t:'String'},{n:'mimeType',t:'String'},{n:'size',t:'Int'},{n:'objectKey',t:'String'},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:['[projectId, deletedAt]'], queryFiles:2, queryCount:8
  },
  { id:'reports', label:'Report', layer:'auxiliary', fields:8, indexes:0, fk:2, softDel:true,
    desc:'项目报告',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'title',t:'String'},{n:'type',t:'String'},{n:'templateId',t:'String?',fk:1},{n:'content',t:'String?'},{n:'status',t:'String'},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:[], queryFiles:1, queryCount:6
  },
  { id:'report_templates', label:'ReportTemplate', layer:'auxiliary', fields:7, indexes:0, fk:0, softDel:true,
    desc:'报告模板',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'name',t:'String'},{n:'type',t:'String'},{n:'content',t:'String'},{n:'isDefault',t:'Boolean'},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:[], queryFiles:2, queryCount:6
  },
  { id:'project_templates', label:'ProjectTemplate', layer:'auxiliary', fields:6, indexes:0, fk:1, softDel:true,
    desc:'项目模板',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'name',t:'String'},{n:'description',t:'String?'},{n:'config',t:'Json'},{n:'createdById',t:'String',fk:1},{n:'deletedAt',t:'DateTime?',sd:1}],
    indexList:[], queryFiles:1, queryCount:6
  },
  { id:'api_keys', label:'ApiKey', layer:'auxiliary', fields:8, indexes:1, fk:1, softDel:false,
    desc:'API密钥认证',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'name',t:'String'},{n:'keyPrefix/keyHash',t:'String'},{n:'lastUsedAt/expiresAt',t:'DateTime?'},{n:'isActive',t:'Boolean'}],
    indexList:['[keyPrefix, isActive]'], queryFiles:1, queryCount:6
  },
  { id:'automation_rules', label:'AutomationRule', layer:'auxiliary', fields:8, indexes:2, fk:1, softDel:false,
    desc:'自动化规则',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'projectId',t:'String',fk:1},{n:'name',t:'String'},{n:'triggerEvent',t:'String',ix:1},{n:'triggerCondition',t:'Text?'},{n:'actionType',t:'String'},{n:'actionConfig',t:'Json?'},{n:'enabled',t:'Boolean'}],
    indexList:['[projectId]','[triggerEvent]'], queryFiles:1, queryCount:6
  },
  { id:'dashboard_widgets', label:'DashboardWidget', layer:'auxiliary', fields:5, indexes:1, fk:1, softDel:false,
    desc:'仪表盘Widget配置',
    fieldList:[{n:'id',t:'UUID',pk:1},{n:'userId',t:'String',fk:1},{n:'widgetKey',t:'String'},{n:'config',t:'Json?'},{n:'position',t:'Int'}],
    indexList:['[userId, widgetKey] unique'], queryFiles:1, queryCount:4
  },
];

const links: LinkItem[] = [
  {source:'projects',target:'tasks',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'requirements',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'milestones',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'sprints',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'epics',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'workflows',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'discussions',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'wiki_pages',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'budgets',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'risks',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'defects',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'releases',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'test_plans',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'test_cases',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'project_members',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'custom_roles',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'file_records',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'automation_rules',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'daily_report_items',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'objectives',type:'1:N',cascade:'CASCADE',label:'projectId'},
  {source:'projects',target:'compiled_reports',type:'1:N',cascade:'SET_NULL',label:'projectId'},
  {source:'users',target:'tasks',type:'via',cascade:'-',label:'TaskAssignee'},
  {source:'users',target:'requirements',type:'1:N',cascade:'-',label:'creatorId'},
  {source:'users',target:'notifications',type:'1:N',cascade:'CASCADE',label:'userId'},
  {source:'users',target:'audit_logs',type:'1:N',cascade:'-',label:'userId'},
  {source:'users',target:'time_entries',type:'1:N',cascade:'CASCADE',label:'userId'},
  {source:'users',target:'project_members',type:'1:N',cascade:'CASCADE',label:'userId'},
  {source:'users',target:'api_keys',type:'1:N',cascade:'CASCADE',label:'userId'},
  {source:'users',target:'dashboard_widgets',type:'1:N',cascade:'CASCADE',label:'userId'},
  {source:'users',target:'daily_reports',type:'1:N',cascade:'CASCADE',label:'userId'},
  {source:'users',target:'risks',type:'1:1',cascade:'-',label:'ownerId'},
  {source:'users',target:'departments',type:'1:1',cascade:'SET_NULL',label:'managerId'},
  {source:'users',target:'teams',type:'1:1',cascade:'SET_NULL',label:'leaderId'},
  {source:'users',target:'approval_records',type:'1:N',cascade:'-',label:'approverId'},
  {source:'epics',target:'requirements',type:'1:N',cascade:'SET_NULL',label:'epicId'},
  {source:'requirements',target:'tasks',type:'1:N',cascade:'SET_NULL',label:'requirementId'},
  {source:'requirements',target:'defects',type:'1:N',cascade:'SET_NULL',label:'requirementId'},
  {source:'requirements',target:'test_cases',type:'1:N',cascade:'SET_NULL',label:'requirementId'},
  {source:'tasks',target:'task_assignees',type:'1:N',cascade:'CASCADE',label:'taskId'},
  {source:'tasks',target:'task_dependencies',type:'1:N',cascade:'CASCADE',label:'sourceTaskId'},
  {source:'tasks',target:'task_comments',type:'1:N',cascade:'CASCADE',label:'taskId'},
  {source:'tasks',target:'task_tags',type:'1:N',cascade:'CASCADE',label:'taskId'},
  {source:'tasks',target:'time_entries',type:'1:N',cascade:'CASCADE',label:'taskId'},
  {source:'tasks',target:'file_records',type:'1:N',cascade:'SET_NULL',label:'taskId'},
  {source:'tasks',target:'defects',type:'1:N',cascade:'SET_NULL',label:'taskId'},
  {source:'tasks',target:'test_cases',type:'1:N',cascade:'SET_NULL',label:'taskId'},
  {source:'tasks',target:'daily_report_items',type:'1:N',cascade:'SET_NULL',label:'taskId'},
  {source:'tasks',target:'tasks',type:'self',cascade:'SET_NULL',label:'parentId'},
  {source:'sprints',target:'tasks',type:'1:N',cascade:'SET_NULL',label:'sprintId'},
  {source:'sprints',target:'releases',type:'1:N',cascade:'SET_NULL',label:'sprintId'},
  {source:'sprints',target:'test_plans',type:'1:N',cascade:'SET_NULL',label:'sprintId'},
  {source:'milestones',target:'tasks',type:'1:N',cascade:'SET_NULL',label:'milestoneId'},
  {source:'milestones',target:'milestone_dependencies',type:'1:N',cascade:'CASCADE',label:'predecessorId'},
  {source:'workflows',target:'workflow_states',type:'1:N',cascade:'CASCADE',label:'workflowId'},
  {source:'workflows',target:'workflow_transitions',type:'1:N',cascade:'CASCADE',label:'workflowId'},
  {source:'workflow_states',target:'workflow_transitions',type:'1:N',cascade:'CASCADE',label:'fromStateId/toStateId'},
  {source:'discussions',target:'discussion_replies',type:'1:N',cascade:'CASCADE',label:'discussionId'},
  {source:'wiki_pages',target:'wiki_versions',type:'1:N',cascade:'CASCADE',label:'pageId'},
  {source:'wiki_pages',target:'wiki_pages',type:'self',cascade:'SET_NULL',label:'parentId'},
  {source:'tags',target:'task_tags',type:'1:N',cascade:'CASCADE',label:'tagId'},
  {source:'budgets',target:'cost_entries',type:'1:N',cascade:'CASCADE',label:'budgetId'},
  {source:'budgets',target:'budget_categories',type:'1:N',cascade:'CASCADE',label:'budgetId'},
  {source:'budget_categories',target:'cost_entries',type:'1:N',cascade:'SET_NULL',label:'categoryId'},
  {source:'time_entries',target:'cost_entries',type:'1:N',cascade:'SET_NULL',label:'timeEntryId'},
  {source:'departments',target:'teams',type:'1:N',cascade:'SET_NULL',label:'departmentId'},
  {source:'departments',target:'departments',type:'self',cascade:'SET_NULL',label:'parentId'},
  {source:'test_plans',target:'test_cases',type:'1:N',cascade:'SET_NULL',label:'testPlanId'},
  {source:'test_plans',target:'test_executions',type:'1:N',cascade:'CASCADE',label:'testPlanId'},
  {source:'test_cases',target:'test_executions',type:'1:N',cascade:'CASCADE',label:'testCaseId'},
  {source:'objectives',target:'key_results',type:'1:N',cascade:'CASCADE',label:'objectiveId'},
  {source:'objectives',target:'objectives',type:'self',cascade:'SET_NULL',label:'parentId'},
  {source:'daily_reports',target:'daily_report_items',type:'1:N',cascade:'CASCADE',label:'reportId'},
  {source:'compiled_reports',target:'compiled_report_versions',type:'1:N',cascade:'CASCADE',label:'compiledReportId'},
  {source:'report_templates',target:'reports',type:'1:N',cascade:'SET_NULL',label:'templateId'},
  {source:'system_roles',target:'system_role_permissions',type:'1:N',cascade:'CASCADE',label:'systemRoleId'},
  {source:'system_permissions',target:'system_role_permissions',type:'1:N',cascade:'CASCADE',label:'systemPermissionId'},
  {source:'system_roles',target:'user_system_roles',type:'1:N',cascade:'CASCADE',label:'systemRoleId'},
  {source:'users',target:'user_system_roles',type:'1:N',cascade:'CASCADE',label:'userId'},
  {source:'custom_roles',target:'member_roles',type:'1:N',cascade:'SET_NULL',label:'customRoleId'},
];

export default function DatabaseGraphPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [detailData, setDetailData] = useState<TableItem | null>(null);
  const [searchText, setSearchText] = useState('');
  const [activeFilters, setActiveFilters] = useState<Set<string>>(new Set(Object.keys(LAYERS)));

  const showDetail = useCallback((d: TableItem) => {
    setDetailData(d);
  }, []);

  const closePanel = useCallback(() => {
    setDetailData(null);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    d3.select(container).selectAll('*').remove();

    const svg = d3.select(container).append('svg')
      .attr('width', width).attr('height', height);

    const g = svg.append('g');

    svg.call(d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.1, 4]).on('zoom', (e) => {
      g.attr('transform', e.transform);
    }));

    const connectionCounts: Record<string, number> = {};
    tables.forEach(t => connectionCounts[t.id] = 0);
    links.forEach(l => {
      connectionCounts[l.source] = (connectionCounts[l.source] || 0) + 1;
      connectionCounts[l.target] = (connectionCounts[l.target] || 0) + 1;
    });

    const maxConn = Math.max(...Object.values(connectionCounts), 1);

    const simNodes = tables.map(t => ({ ...t }));
    const simLinks = links.map(l => ({ ...l }));

    const simulation = d3.forceSimulation(simNodes as d3.SimulationNodeDatum[])
      .force('link', d3.forceLink(simLinks as d3.SimulationLinkDatum<d3.SimulationNodeDatum>[])
        .id((d: any) => d.id).distance((d: any) => {
          if (d.type === 'self') return 60;
          if (d.type === 'via') return 120;
          return 80;
        }).strength((d: any) => d.type === 'via' ? 0.3 : 0.6))
      .force('charge', d3.forceManyBody().strength((d: any) => {
        const conn = connectionCounts[(d as any).id] || 1;
        return -200 - conn * 15;
      }))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius((d: any) => {
        const conn = connectionCounts[(d as any).id] || 1;
        return 15 + (conn / maxConn) * 25;
      }))
      .force('x', d3.forceX(width / 2).strength(0.03))
      .force('y', d3.forceY(height / 2).strength(0.03));

    const linkGroup = g.append('g').attr('class', 'links');
    const linkElements = linkGroup.selectAll('line')
      .data(simLinks).join('line')
      .attr('class', 'link')
      .style('stroke', 'rgba(255,255,255,0.08)')
      .style('stroke-width', 1);

    const linkLabels = linkGroup.selectAll('text')
      .data(simLinks.filter((d: any) => d.type !== '1:N')).join('text')
      .style('font-size', '8px')
      .style('fill', 'rgba(255,255,255,0.25)')
      .style('pointer-events', 'none')
      .text((d: any) => d.label);

    const nodeGroup = g.append('g').attr('class', 'nodes');
    const nodeElements = nodeGroup.selectAll('g')
      .data(simNodes).join('g')
      .attr('class', 'node')
      .call(d3.drag<SVGGElement, any>()
        .on('start', (e: any, d: any) => {
          if (!e.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x; d.fy = d.y;
        })
        .on('drag', (e: any, d: any) => { d.fx = e.x; d.fy = e.y; })
        .on('end', (e: any, d: any) => {
          if (!e.active) simulation.alphaTarget(0);
          d.fx = null; d.fy = null;
        }));

    nodeElements.each(function(d: any) {
      const conn = connectionCounts[d.id] || 1;
      const radius = 10 + (conn / maxConn) * 20;
      const layerColor = LAYERS[d.layer]?.color || '#666';

      d3.select(this).append('circle')
        .attr('r', radius)
        .attr('fill', layerColor + '33')
        .attr('stroke', layerColor)
        .style('stroke-width', 2)
        .style('cursor', 'pointer')
        .on('click', (e: any) => { e.stopPropagation(); showDetail(d); })
        .on('mouseenter', () => highlightConnections(d))
        .on('mouseleave', unhighlightAll);

      d3.select(this).append('text')
        .attr('dy', -radius - 4)
        .style('font-size', '10px')
        .style('fill', 'rgba(255,255,255,0.7)')
        .style('pointer-events', 'none')
        .style('text-anchor', 'middle')
        .style('font-weight', '500')
        .text(d.label);

      d3.select(this).append('text')
        .attr('dy', 4)
        .style('font-size', '8px')
        .style('fill', 'rgba(255,255,255,0.4)')
        .style('pointer-events', 'none')
        .style('text-anchor', 'middle')
        .text(conn);
    });

    function highlightConnections(d: any) {
      const connectedIds = new Set([d.id]);
      simLinks.forEach((l: any) => {
        const sId = l.source.id || l.source;
        const tId = l.target.id || l.target;
        if (sId === d.id) connectedIds.add(tId);
        if (tId === d.id) connectedIds.add(sId);
      });

      linkElements
        .style('stroke', (l: any) => {
          const sId = l.source.id || l.source;
          const tId = l.target.id || l.target;
          return (sId === d.id || tId === d.id) ? 'rgba(126,184,255,0.5)' : 'rgba(255,255,255,0.08)';
        })
        .style('stroke-width', (l: any) => {
          const sId = l.source.id || l.source;
          const tId = l.target.id || l.target;
          return (sId === d.id || tId === d.id) ? 2 : 1;
        });

      nodeElements.select('circle').style('opacity', (n: any) => connectedIds.has(n.id) ? 1 : 0.15);
      nodeElements.selectAll('text').style('opacity', (n: any) => connectedIds.has(n.id) ? 1 : 0.15);
      linkElements.style('opacity', (l: any) => {
        const sId = l.source.id || l.source;
        const tId = l.target.id || l.target;
        return (sId === d.id || tId === d.id) ? 1 : 0.03;
      });
    }

    function unhighlightAll() {
      nodeElements.select('circle').style('opacity', 1);
      nodeElements.selectAll('text').style('opacity', 1);
      linkElements.style('stroke', 'rgba(255,255,255,0.08)').style('stroke-width', 1).style('opacity', 1);
    }

    simulation.on('tick', () => {
      linkElements
        .attr('x1', (d: any) => d.source.x).attr('y1', (d: any) => d.source.y)
        .attr('x2', (d: any) => d.target.x).attr('y2', (d: any) => d.target.y);

      linkLabels
        .attr('x', (d: any) => (d.source.x + d.target.x) / 2)
        .attr('y', (d: any) => (d.source.y + d.target.y) / 2);

      nodeElements.attr('transform', (d: any) => `translate(${d.x},${d.y})`);
    });

    const handleResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      svg.attr('width', w).attr('height', h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      simulation.stop();
    };
  }, [showDetail]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value.toLowerCase();
    setSearchText(e.target.value);
    if (!containerRef.current) return;
    const svg = d3.select(containerRef.current).select('svg');
    const nodeElements = svg.selectAll('.node');
    const linkElements = svg.selectAll('.link');
    if (!q) {
      nodeElements.select('circle').style('opacity', 1);
      nodeElements.selectAll('text').style('opacity', 1);
      linkElements.style('opacity', 1);
      return;
    }
    const matchedIds = new Set<string>();
    tables.forEach(t => {
      if (t.label.toLowerCase().includes(q) || t.id.toLowerCase().includes(q) || t.desc.includes(q)) {
        matchedIds.add(t.id);
      }
    });
    nodeElements.select('circle').style('opacity', (n: any) => matchedIds.has(n.id) ? 1 : 0.1);
    nodeElements.selectAll('text').style('opacity', (n: any) => matchedIds.has(n.id) ? 1 : 0.1);
    linkElements.style('opacity', (l: any) => {
      const sId = l.source.id || l.source;
      const tId = l.target.id || l.target;
      return (matchedIds.has(sId) && matchedIds.has(tId)) ? 0.6 : 0.02;
    });
  };

  const toggleFilter = (key: string) => {
    setActiveFilters(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const svg = d3.select(containerRef.current).select('svg');
    const nodeElements = svg.selectAll('.node');
    const linkElements = svg.selectAll('.link');
    nodeElements.select('circle').style('opacity', (n: any) => activeFilters.has(n.layer) ? 1 : 0.05);
    nodeElements.selectAll('text').style('opacity', (n: any) => activeFilters.has(n.layer) ? 1 : 0.05);
    linkElements.style('opacity', (l: any) => {
      const sId = l.source.id || l.source;
      const tId = l.target.id || l.target;
      const sTable = tables.find(t => t.id === sId);
      const tTable = tables.find(t => t.id === tId);
      return (sTable && tTable && activeFilters.has(sTable.layer) && activeFilters.has(tTable.layer)) ? 1 : 0.02;
    });
  }, [activeFilters]);

  const relatedLinks = detailData ? links.filter(l => {
    const sId = typeof l.source === 'string' ? l.source : (l.source as any).id;
    const tId = typeof l.target === 'string' ? l.target : (l.target as any).id;
    return sId === detailData.id || tId === detailData.id;
  }) : [];

  const relatedTables = new Set<string>();
  relatedLinks.forEach(l => {
    const sId = typeof l.source === 'string' ? l.source : (l.source as any).id;
    const tId = typeof l.target === 'string' ? l.target : (l.target as any).id;
    if (sId !== detailData?.id) relatedTables.add(sId);
    if (tId !== detailData?.id) relatedTables.add(tId);
  });

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#0a0e1a', color: '#e0e6f0', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 100, background: 'rgba(10,14,26,0.92)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '12px 24px', display: 'flex', alignItems: 'center', gap: 16 }}>
        <h1 style={{ fontSize: 16, fontWeight: 600, color: '#7eb8ff', whiteSpace: 'nowrap', margin: 0 }}>
          🗄️ 数据库关系网络
        </h1>
        <input
          type="text"
          value={searchText}
          onChange={handleSearch}
          placeholder="搜索表名..."
          style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '6px 12px', color: '#e0e6f0', fontSize: 13, width: 220, outline: 'none' }}
        />
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {Object.entries(LAYERS).map(([key, val]) => (
            <button
              key={key}
              onClick={() => toggleFilter(key)}
              style={{
                padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer',
                border: `1px solid ${activeFilters.has(key) ? val.color : 'rgba(255,255,255,0.1)'}`,
                background: activeFilters.has(key) ? `${val.color}18` : 'rgba(255,255,255,0.04)',
                color: activeFilters.has(key) ? val.color : '#8aa',
                transition: 'all 0.2s', whiteSpace: 'nowrap'
              }}
            >
              {val.label}
            </button>
          ))}
        </div>
        <div style={{ marginLeft: 'auto', fontSize: 11, color: '#4a6a8a', whiteSpace: 'nowrap' }}>
          {tables.length} 张表 · {links.length} 条关联
        </div>
      </div>

      <div ref={containerRef} style={{ width: '100%', height: '100%', paddingTop: 52 }} />

      <div style={{ position: 'absolute', bottom: 16, left: 16, zIndex: 100, background: 'rgba(10,14,26,0.9)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: '12px 16px' }}>
        <div style={{ fontSize: 11, color: '#4a6a8a', marginBottom: 8, letterSpacing: 1, fontWeight: 700 }}>架构分层</div>
        {Object.entries(LAYERS).map(([key, val]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0', fontSize: 11 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: val.color, display: 'inline-block' }} />
            {val.label}
          </div>
        ))}
      </div>

      {detailData && (
        <div style={{ position: 'absolute', right: 0, top: 52, bottom: 0, width: 400, zIndex: 99, background: 'rgba(10,14,26,0.95)', backdropFilter: 'blur(16px)', borderLeft: '1px solid rgba(255,255,255,0.06)', overflowY: 'auto', padding: 20 }}>
          <button onClick={closePanel} style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', color: '#4a6a8a', fontSize: 20, cursor: 'pointer' }}>✕</button>
          <div style={{ fontSize: 20, fontWeight: 700, color: LAYERS[detailData.layer]?.color, marginBottom: 4 }}>
            {LAYERS[detailData.layer]?.icon} {detailData.label}
          </div>
          <div style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, display: 'inline-block', marginBottom: 12, background: `${LAYERS[detailData.layer]?.color}22`, color: LAYERS[detailData.layer]?.color }}>
            {LAYERS[detailData.layer]?.label}
          </div>
          <p style={{ fontSize: 12, color: '#8aa', marginBottom: 8 }}>{detailData.desc}</p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
            {[
              { value: detailData.fields, label: '字段数' },
              { value: detailData.indexes, label: '索引数' },
              { value: detailData.queryFiles, label: '涉及文件' },
              { value: detailData.queryCount, label: '查询次数' },
            ].map(stat => (
              <div key={stat.label} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 8, padding: 10, textAlign: 'center' }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: LAYERS[detailData.layer]?.color }}>{stat.value}</div>
                <div style={{ fontSize: 10, color: '#4a6a8a' }}>{stat.label}</div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 12, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1, margin: '16px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 4 }}>字段定义</div>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {detailData.fieldList.map((f) => (
              <li key={f.n} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 12 }}>
                <span style={{ color: '#7eb8ff', fontFamily: 'Consolas, monospace', fontSize: 11 }}>{f.n}</span>
                <span style={{ color: '#4a6a8a', fontSize: 10 }}>{f.t}</span>
                {f.pk && <span style={{ fontSize: 9, padding: '1px 4px', borderRadius: 3, background: 'rgba(255,183,77,0.15)', color: '#ffb74d' }}>PK</span>}
                {f.fk && <span style={{ fontSize: 9, padding: '1px 4px', borderRadius: 3, background: 'rgba(126,184,255,0.15)', color: '#7eb8ff' }}>FK</span>}
                {f.uq && <span style={{ fontSize: 9, padding: '1px 4px', borderRadius: 3, background: 'rgba(171,130,255,0.15)', color: '#ab82ff' }}>UQ</span>}
                {f.ix && <span style={{ fontSize: 9, padding: '1px 4px', borderRadius: 3, background: 'rgba(78,204,163,0.15)', color: '#4ecca3' }}>IX</span>}
                {f.sd && <span style={{ fontSize: 9, padding: '1px 4px', borderRadius: 3, background: 'rgba(255,107,107,0.15)', color: '#ff6b6b' }}>软删</span>}
              </li>
            ))}
          </ul>

          <div style={{ fontSize: 12, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1, margin: '16px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 4 }}>索引 ({detailData.indexList.length})</div>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {detailData.indexList.length ? detailData.indexList.map((idx) => (
              <li key={idx} style={{ padding: '3px 8px', margin: '2px 0', background: 'rgba(255,255,255,0.03)', borderRadius: 4, fontSize: 11, fontFamily: 'Consolas, monospace' }}>{idx}</li>
            )) : <li style={{ color: '#4a6a8a', fontSize: 11 }}>无显式索引</li>}
          </ul>

          <div style={{ fontSize: 12, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1, margin: '16px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 4 }}>关联关系 ({relatedLinks.length})</div>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {relatedLinks.map((l, i) => {
              const sId = typeof l.source === 'string' ? l.source : (l.source as any).id;
              const tId = typeof l.target === 'string' ? l.target : (l.target as any).id;
              const isSource = sId === detailData.id;
              const otherId = isSource ? tId : sId;
              const otherTable = tables.find(t => t.id === otherId);
              const otherLayer = LAYERS[otherTable?.layer || ''];
              const direction = isSource ? '→' : '←';
              return (
                <li key={`link-${sId}-${tId}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', margin: '2px 0', background: 'rgba(255,255,255,0.03)', borderRadius: 6, fontSize: 12 }}>
                  <span style={{ color: otherLayer?.color }}>{otherLayer?.icon}</span>
                  <span style={{ color: otherLayer?.color, fontWeight: 500 }}>{otherTable?.label || otherId}</span>
                  <span style={{ color: '#4a6a8a' }}>{direction}</span>
                  <span style={{ fontSize: 10, color: '#6a8' }}>{l.label}</span>
                  <span style={{ fontSize: 9, color: '#4a6a8a', marginLeft: 'auto' }}>{l.type}</span>
                  {l.cascade && l.cascade !== '-' && <span style={{ fontSize: 9, color: '#ff6b6b' }}>{l.cascade}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
