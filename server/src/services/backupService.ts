import prisma from '../config/database';

interface ExportData {
  version: number;
  exportedAt: string;
  project: any;
  tasks: any[];
  requirements: any[];
  milestones: any[];
  sprints: any[];
  wikiPages: any[];
  discussions: any[];
  tags: any[];
  epics: any[];
}

export async function exportProjectData(projectId: string): Promise<ExportData> {
  // 查询项目基本信息
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
  });

  if (!project) {
    throw new Error('项目不存在');
  }

  // 并行查询所有关联数据（过滤 deletedAt: null）
  const [
    tasks,
    requirements,
    milestones,
    sprints,
    wikiPages,
    discussions,
    tags,
    epics,
  ] = await Promise.all([
    prisma.task.findMany({
      where: { projectId, deletedAt: null },
      include: {
        assignees: { include: { user: { select: { id: true, username: true } } } },
        tags: { include: { tag: true } },
        dependencies: true,
        children: { select: { id: true } },
      },
    }),
    prisma.requirement.findMany({
      where: { projectId, deletedAt: null },
      include: {
        tasks: { select: { id: true } },
        epic: { select: { id: true, title: true } },
        creator: { select: { id: true, username: true } },
        reviewer: { select: { id: true, username: true } },
      },
    }),
    prisma.milestone.findMany({
      where: { projectId, deletedAt: null },
      include: { tasks: { select: { id: true } } },
    }),
    prisma.sprint.findMany({
      where: { projectId, deletedAt: null },
      include: { tasks: { select: { id: true } } },
    }),
    prisma.wikiPage.findMany({
      where: { projectId, deletedAt: null },
    }),
    prisma.discussion.findMany({
      where: { projectId, deletedAt: null },
      include: {
        createdBy: { select: { id: true, username: true } },
        replies: {
          where: { deletedAt: null },
          include: { user: { select: { id: true, username: true } } },
        },
      },
    }),
    prisma.tag.findMany({
      where: { projectId },
    }),
    prisma.epic.findMany({
      where: { projectId, deletedAt: null },
      include: {
        requirements: { select: { id: true } },
      },
    }),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    project: {
      name: project.name,
      description: project.description,
      status: project.status,
      startDate: project.startDate?.toISOString() || null,
      endDate: project.endDate?.toISOString() || null,
    },
    tasks,
    requirements,
    milestones,
    sprints,
    wikiPages,
    discussions,
    tags,
    epics,
  };
}

export async function importProjectData(
  projectId: string,
  data: ExportData
): Promise<{ imported: Record<string, number> }> {
  // 验证版本兼容性
  if (!data.version || data.version !== 1) {
    throw new Error(`备份数据版本不兼容: ${data.version}，仅支持版本 1`);
  }

  if (!data.project) {
    throw new Error('无效的备份数据：缺少项目信息');
  }

  const result: Record<string, number> = {
    tasks: 0,
    requirements: 0,
    milestones: 0,
    sprints: 0,
    wikiPages: 0,
    discussions: 0,
    tags: 0,
    epics: 0,
  };

  await prisma.$transaction(async (tx) => {
    // 1. 先软删除所有现有数据
    await tx.task.updateMany({
      where: { projectId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await tx.requirement.updateMany({
      where: { projectId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await tx.milestone.updateMany({
      where: { projectId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await tx.sprint.updateMany({
      where: { projectId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await tx.wikiPage.updateMany({
      where: { projectId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await tx.discussion.updateMany({
      where: { projectId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await tx.epic.updateMany({
      where: { projectId, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    // 更新项目基本信息
    await tx.project.update({
      where: { id: projectId },
      data: {
        name: data.project.name,
        description: data.project.description,
        status: data.project.status,
        startDate: data.project.startDate ? new Date(data.project.startDate) : null,
        endDate: data.project.endDate ? new Date(data.project.endDate) : null,
      },
    });

    // ID 映射表: oldId -> newId
    const idMap = new Map<string, string>();

    // 2. 导入 Epics
    if (data.epics && data.epics.length > 0) {
      for (const epic of data.epics) {
        const newEpic = await tx.epic.create({
          data: {
            projectId,
            title: epic.title,
            description: epic.description || null,
            color: epic.color || null,
            status: epic.status || 'active',
            sortOrder: epic.sortOrder || 0,
          },
        });
        idMap.set(epic.id, newEpic.id);
        result.epics++;
      }
    }

    // 3. 导入 Tags
    if (data.tags && data.tags.length > 0) {
      for (const tag of data.tags) {
        const newTag = await tx.tag.create({
          data: {
            projectId,
            name: tag.name,
            color: tag.color || '#1677ff',
          },
        });
        idMap.set(tag.id, newTag.id);
        result.tags++;
      }
    }

    // 4. 导入 Milestones
    if (data.milestones && data.milestones.length > 0) {
      for (const milestone of data.milestones) {
        const newMilestone = await tx.milestone.create({
          data: {
            projectId,
            name: milestone.name,
            dueDate: milestone.dueDate ? new Date(milestone.dueDate) : null,
            status: milestone.status || 'pending',
          },
        });
        idMap.set(milestone.id, newMilestone.id);
        result.milestones++;
      }
    }

    // 5. 导入 Sprints
    if (data.sprints && data.sprints.length > 0) {
      for (const sprint of data.sprints) {
        const newSprint = await tx.sprint.create({
          data: {
            projectId,
            name: sprint.name,
            goal: sprint.goal || null,
            startDate: sprint.startDate ? new Date(sprint.startDate) : null,
            endDate: sprint.endDate ? new Date(sprint.endDate) : null,
            status: sprint.status || 'planning',
            sortOrder: sprint.sortOrder || 0,
          },
        });
        idMap.set(sprint.id, newSprint.id);
        result.sprints++;
      }
    }

    // 6. 导入 Requirements（先导入，因为 Tasks 依赖 Requirements 和 Epics）
    if (data.requirements && data.requirements.length > 0) {
      for (const req of data.requirements) {
        const newReq = await tx.requirement.create({
          data: {
            projectId,
            epicId: req.epicId ? (idMap.get(req.epicId) || req.epicId) : null,
            title: req.title,
            description: req.description || null,
            priority: req.priority || 'P2',
            status: req.status || 'pending_review',
            storyPoints: req.storyPoints || null,
            creatorId: req.creatorId,
            reviewerId: req.reviewerId || null,
            reviewNote: req.reviewNote || null,
            sortOrder: req.sortOrder || 0,
          },
        });
        idMap.set(req.id, newReq.id);
        result.requirements++;
      }
    }

    // 7. 导入 Tasks（后导入，需要 parentId, requirementId, epicId, sprintId 映射）
    if (data.tasks && data.tasks.length > 0) {
      for (const task of data.tasks) {
        const newTask = await tx.task.create({
          data: {
            projectId,
            requirementId: task.requirementId ? (idMap.get(task.requirementId) || task.requirementId) : null,
            title: task.title,
            description: task.description || null,
            descriptionHtml: task.descriptionHtml || null,
            priority: task.priority || 'P2',
            status: task.status || 'todo',
            startDate: task.startDate ? new Date(task.startDate) : null,
            endDate: task.endDate ? new Date(task.endDate) : null,
            estimatedHours: task.estimatedHours || null,
            actualHours: task.actualHours || null,
            progress: task.progress || 0,
            storyPoints: task.storyPoints || null,
            // parentId 需要在所有 tasks 创建后统一映射，先设为 null
            parentId: null,
            milestoneId: task.milestoneId ? (idMap.get(task.milestoneId) || task.milestoneId) : null,
            sprintId: task.sprintId ? (idMap.get(task.sprintId) || task.sprintId) : null,
          },
        });
        idMap.set(task.id, newTask.id);
        result.tasks++;

        // 导入标签关联
        if (task.tags && task.tags.length > 0) {
          for (const tt of task.tags) {
            const mappedTagId = idMap.get(tt.tagId) || tt.tagId;
            const existingTag = await tx.tag.findUnique({ where: { id: mappedTagId } });
            if (existingTag) {
              await tx.taskTag.create({
                data: {
                  taskId: newTask.id,
                  tagId: mappedTagId,
                },
              });
            }
          }
        }

        // 导入依赖关系
        if (task.dependencies && task.dependencies.length > 0) {
          for (const dep of task.dependencies) {
            // 依赖映射需在所有 tasks 创建后再处理，先跳过（将在后面统一处理）
          }
        }
      }
    }

    // 8. 更新 Tasks 的 parentId（现在所有 tasks 都已创建，idMap 完整）
    if (data.tasks && data.tasks.length > 0) {
      for (const task of data.tasks) {
        if (task.parentId) {
          const newTaskId = idMap.get(task.id);
          const newParentId = idMap.get(task.parentId);
          if (newTaskId && newParentId) {
            await tx.task.update({
              where: { id: newTaskId },
              data: { parentId: newParentId },
            });
          }
        }
      }
    }

    // 9. 导入 Tasks 的依赖关系
    if (data.tasks && data.tasks.length > 0) {
      for (const task of data.tasks) {
        if (task.dependencies && task.dependencies.length > 0) {
          const newSourceId = idMap.get(task.id);
          if (!newSourceId) {continue;}
          for (const dep of task.dependencies) {
            const newTargetId = idMap.get(dep.targetTaskId) || dep.targetTaskId;
            if (newSourceId && newTargetId) {
              try {
                await tx.taskDependency.create({
                  data: {
                    sourceTaskId: newSourceId,
                    targetTaskId: newTargetId,
                    type: dep.type || 'FS',
                  },
                });
              } catch {
                // 依赖已存在则跳过
              }
            }
          }
        }
      }
    }

    // 10. 导入 Wiki Pages（包含 parentId 映射）
    if (data.wikiPages && data.wikiPages.length > 0) {
      // 先创建父页面
      const pagesWithoutParent = data.wikiPages.filter((p: any) => !p.parentId);
      for (const page of pagesWithoutParent) {
        const newPage = await tx.wikiPage.create({
          data: {
            projectId,
            title: page.title,
            content: page.content,
            contentHtml: page.contentHtml || null,
            parentId: null,
            sortOrder: page.sortOrder || 0,
            createdById: page.createdById,
          },
        });
        idMap.set(page.id, newPage.id);
        result.wikiPages++;
      }

      // 再创建有父节点的页面
      const pagesWithParent = data.wikiPages.filter((p: any) => p.parentId);
      for (const page of pagesWithParent) {
        const mappedParentId = idMap.get(page.parentId) || page.parentId;
        const newPage = await tx.wikiPage.create({
          data: {
            projectId,
            title: page.title,
            content: page.content,
            contentHtml: page.contentHtml || null,
            parentId: mappedParentId,
            sortOrder: page.sortOrder || 0,
            createdById: page.createdById,
          },
        });
        idMap.set(page.id, newPage.id);
        result.wikiPages++;
      }
    }

    // 11. 导入 Discussions（含回复）
    if (data.discussions && data.discussions.length > 0) {
      for (const disc of data.discussions) {
        const newDisc = await tx.discussion.create({
          data: {
            projectId,
            title: disc.title,
            content: disc.content,
            category: disc.category || 'general',
            isPinned: disc.isPinned || false,
            createdById: disc.createdById || disc.createdBy?.id,
          },
        });
        result.discussions++;

        // 导入回复
        if (disc.replies && disc.replies.length > 0) {
          for (const reply of disc.replies) {
            await tx.discussionReply.create({
              data: {
                discussionId: newDisc.id,
                userId: reply.userId || reply.user?.id,
                content: reply.content,
                createdAt: reply.createdAt ? new Date(reply.createdAt) : undefined,
              },
            });
          }
        }
      }
    }
  });

  return { imported: result };
}

/**
 * 全系统备份 - 导出所有项目和用户（不含密码哈希）
 */
export async function exportSystemData() {
  const [projects, users] = await Promise.all([
    prisma.project.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        startDate: true,
        endDate: true,
        createdAt: true,
      },
    }),
    prisma.user.findMany({
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        avatar: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    projects,
    users,
  };
}