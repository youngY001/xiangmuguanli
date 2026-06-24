import axios from 'axios';
import prisma from '../config/database';

interface ZenTaoConfig {
  url: string;
  token: string;
}

interface MappingItem {
  source: string;
  target: string;
  count: number;
}

const PRIORITY_MAP: Record<string, string> = {
  '1': 'high', '2': 'high', '3': 'medium', '4': 'medium', '5': 'low',
};

const STATUS_MAP: Record<string, string> = {
  'wait': 'todo', 'doing': 'in_progress', 'done': 'done',
  'closed': 'closed', 'cancel': 'cancelled', 'pause': 'paused',
  'active': 'in_progress',
};

const DEFECT_SEVERITY_MAP: Record<string, string> = {
  '1': 'critical', '2': 'high', '3': 'medium', '4': 'low',
};

const DEFECT_STATUS_MAP: Record<string, string> = {
  'active': 'new', 'confirmed': 'confirmed', 'fixing': 'fixing',
  'fixed': 'fixed', 'closed': 'closed', 'resolved': 'verified',
};

export class ZenTaoImportService {
  private config: ZenTaoConfig;
  private session: string | null = null;

  constructor(config: ZenTaoConfig) {
    this.config = config;
  }

  private getBaseUrl(): string {
    return this.config.url.replace(/\/+$/, '');
  }

  private async authenticate(): Promise<void> {
    try {
      const res = await axios.get(`${this.getBaseUrl()}/api.php/v1/tokens`, {
        headers: { 'Token': this.config.token },
        timeout: 10000,
      });
      this.session = res.data?.token || this.config.token;
    } catch {
      this.session = this.config.token;
    }
  }

  private async apiGet(path: string): Promise<any> {
    if (!this.session) await this.authenticate();
    try {
      const res = await axios.get(`${this.getBaseUrl()}/api.php/v1${path}`, {
        headers: {
          'Token': this.session || this.config.token,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      });
      return res.data;
    } catch (error: any) {
      if (error.response?.status === 401) {
        await this.authenticate();
        const res = await axios.get(`${this.getBaseUrl()}/api.php/v1${path}`, {
          headers: {
            'Token': this.session || this.config.token,
            'Content-Type': 'application/json',
          },
          timeout: 15000,
        });
        return res.data;
      }
      throw error;
    }
  }

  async connect(): Promise<{ success: boolean; data: MappingItem[] }> {
    await this.authenticate();

    const [projects, stories, tasks, bugs] = await Promise.allSettled([
      this.apiGet('/projects'),
      this.apiGet('/stories'),
      this.apiGet('/tasks'),
      this.apiGet('/bugs'),
    ]);

    const projectCount = this.extractCount(projects);
    const storyCount = this.extractCount(stories);
    const taskCount = this.extractCount(tasks);
    const bugCount = this.extractCount(bugs);

    return {
      success: true,
      data: [
        { source: '禅道项目', target: '项目', count: projectCount },
        { source: '禅道需求/故事', target: '需求', count: storyCount },
        { source: '禅道任务', target: '任务', count: taskCount },
        { source: '禅道Bug', target: '缺陷', count: bugCount },
      ],
    };
  }

  private extractCount(result: PromiseSettledResult<any>): number {
    if (result.status === 'fulfilled') {
      const data = result.value?.data;
      if (Array.isArray(data)) return data.length;
      if (data?.total !== undefined) return data.total;
      if (typeof data === 'object' && data !== null) {
        const keys = Object.keys(data);
        if (keys.length > 0 && Array.isArray(data[keys[0]])) return data[keys[0]].length;
      }
    }
    return 0;
  }

  async migrate(userId: string, mappings: { source: string; target: string }[]): Promise<{
    success: boolean;
    data: { created: number; errors: string[]; total: number; details: Record<string, number> };
  }> {
    const errors: string[] = [];
    const details: Record<string, number> = {};
    let totalCreated = 0;

    const shouldMigrate = (target: string) => mappings.some((m) => m.target === target);

    try {
      if (shouldMigrate('项目')) {
        const count = await this.migrateProjects(userId);
        details['项目'] = count;
        totalCreated += count;
      }

      if (shouldMigrate('需求')) {
        const count = await this.migrateRequirements(userId);
        details['需求'] = count;
        totalCreated += count;
      }

      if (shouldMigrate('任务')) {
        const count = await this.migrateTasks(userId);
        details['任务'] = count;
        totalCreated += count;
      }

      if (shouldMigrate('缺陷')) {
        const count = await this.migrateDefects(userId);
        details['缺陷'] = count;
        totalCreated += count;
      }
    } catch (error: any) {
      errors.push(`迁移失败: ${error.message}`);
    }

    return {
      success: errors.length === 0,
      data: {
        created: totalCreated,
        errors,
        total: totalCreated,
        details,
      },
    };
  }

  private async migrateProjects(userId: string): Promise<number> {
    try {
      const res = await this.apiGet('/projects');
      const projects = this.extractList(res);
      let count = 0;

      for (const p of projects) {
        try {
          await prisma.project.create({
            data: {
              name: p.name || p.title || '未命名项目',
              description: p.desc || p.description || '',
              status: this.mapProjectStatus(p.status),
              startDate: p.begin || p.startDate ? new Date(p.begin || p.startDate) : null,
              endDate: p.end || p.endDate ? new Date(p.end || p.endDate) : null,
            },
          });
          count++;
        } catch (e: any) {
          // skip duplicates or errors
        }
      }
      return count;
    } catch {
      return 0;
    }
  }

  private async migrateRequirements(userId: string): Promise<number> {
    try {
      const res = await this.apiGet('/stories');
      const stories = this.extractList(res);
      const projects = await prisma.project.findMany({ take: 1, orderBy: { createdAt: 'desc' } });
      const defaultProjectId = projects[0]?.id;
      if (!defaultProjectId) return 0;

      let count = 0;
      for (const s of stories) {
        try {
          await prisma.requirement.create({
            data: {
              projectId: defaultProjectId,
              title: s.title || s.name || '未命名需求',
              description: s.spec || s.desc || s.description || '',
              priority: PRIORITY_MAP[s.pri || s.priority || '3'] || 'medium',
              status: STATUS_MAP[s.status || 'wait'] || 'pending_review',
              creatorId: userId,
              storyPoints: s.estimate ? Math.ceil(Number(s.estimate)) : null,
            },
          });
          count++;
        } catch {}
      }
      return count;
    } catch {
      return 0;
    }
  }

  private async migrateTasks(userId: string): Promise<number> {
    try {
      const res = await this.apiGet('/tasks');
      const tasks = this.extractList(res);
      const projects = await prisma.project.findMany({ take: 1, orderBy: { createdAt: 'desc' } });
      const defaultProjectId = projects[0]?.id;
      if (!defaultProjectId) return 0;

      let count = 0;
      for (const t of tasks) {
        try {
          await prisma.task.create({
            data: {
              projectId: defaultProjectId,
              title: t.name || t.title || '未命名任务',
              description: t.desc || t.description || '',
              priority: PRIORITY_MAP[t.pri || t.priority || '3'] || 'medium',
              status: STATUS_MAP[t.status || 'wait'] || 'todo',
              startDate: t.estStarted ? new Date(t.estStarted) : null,
              endDate: t.deadline ? new Date(t.deadline) : null,
              estimatedHours: t.estimate ? parseFloat(t.estimate) : null,
              progress: t.progress ? parseInt(t.progress) : 0,
            },
          });
          count++;
        } catch {}
      }
      return count;
    } catch {
      return 0;
    }
  }

  private async migrateDefects(userId: string): Promise<number> {
    try {
      const res = await this.apiGet('/bugs');
      const bugs = this.extractList(res);
      const projects = await prisma.project.findMany({ take: 1, orderBy: { createdAt: 'desc' } });
      const defaultProjectId = projects[0]?.id;
      if (!defaultProjectId) return 0;

      let count = 0;
      for (const b of bugs) {
        try {
          await prisma.defect.create({
            data: {
              projectId: defaultProjectId,
              title: b.title || b.name || '未命名缺陷',
              description: b.steps || b.desc || b.description || '',
              severity: DEFECT_SEVERITY_MAP[b.severity || b.pri || '3'] || 'medium',
              status: DEFECT_STATUS_MAP[b.status || 'active'] || 'new',
              environment: b.os || b.browser || null,
              reportedById: userId,
            },
          });
          count++;
        } catch {}
      }
      return count;
    } catch {
      return 0;
    }
  }

  private extractList(res: any): any[] {
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res)) return res;
    if (res?.data?.list) return res.data.list;
    if (typeof res?.data === 'object' && res.data !== null) {
      const keys = Object.keys(res.data);
      for (const key of keys) {
        if (Array.isArray(res.data[key])) return res.data[key];
      }
    }
    return [];
  }

  private mapProjectStatus(status: string): string {
    const map: Record<string, string> = {
      'wait': 'planning', 'doing': 'active', 'suspended': 'on_hold',
      'closed': 'completed', 'active': 'active',
    };
    return map[status] || 'active';
  }
}
