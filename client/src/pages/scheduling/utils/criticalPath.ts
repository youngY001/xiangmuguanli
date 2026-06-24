interface TaskNode {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  duration: number;
  dependencies: { dependsOnId: string; type: string }[];
}

interface CriticalPathResult {
  criticalPathIds: string[];
  totalDuration: number;
  taskSlack: Record<string, number>;
}

export function calculateCriticalPath(tasks: TaskNode[]): CriticalPathResult {
  if (tasks.length === 0) return { criticalPathIds: [], totalDuration: 0, taskSlack: {} };

  const taskMap = new Map(tasks.map(t => [t.id, t]));
  const earliestStart: Record<string, number> = {};
  const earliestFinish: Record<string, number> = {};
  const latestStart: Record<string, number> = {};
  const latestFinish: Record<string, number> = {};
  const slack: Record<string, number> = {};

  const sorted = topologicalSort(tasks);

  for (const task of sorted) {
    const deps = task.dependencies
      .filter(d => taskMap.has(d.dependsOnId))
      .map(d => earliestFinish[d.dependsOnId] || 0);
    earliestStart[task.id] = deps.length > 0 ? Math.max(...deps) : 0;
    earliestFinish[task.id] = earliestStart[task.id] + task.duration;
  }

  const projectDuration = Math.max(...Object.values(earliestFinish));

  const reverseSorted = [...sorted].reverse();
  for (const task of reverseSorted) {
    const dependents = tasks.filter(t =>
      t.dependencies.some(d => d.dependsOnId === task.id)
    );
    if (dependents.length === 0) {
      latestFinish[task.id] = projectDuration;
    } else {
      latestFinish[task.id] = Math.min(
        ...dependents.map(d => latestStart[d.id] || projectDuration)
      );
    }
    latestStart[task.id] = latestFinish[task.id] - task.duration;
    slack[task.id] = latestStart[task.id] - earliestStart[task.id];
  }

  const criticalPathIds = sorted
    .filter(t => Math.abs(slack[t.id]) < 0.001)
    .map(t => t.id);

  return {
    criticalPathIds,
    totalDuration: projectDuration,
    taskSlack: slack,
  };
}

function topologicalSort(tasks: TaskNode[]): TaskNode[] {
  const inDegree: Record<string, number> = {};
  const adj: Record<string, string[]> = {};

  for (const task of tasks) {
    inDegree[task.id] = 0;
    adj[task.id] = [];
  }

  for (const task of tasks) {
    for (const dep of task.dependencies) {
      if (adj[dep.dependsOnId]) {
        adj[dep.dependsOnId].push(task.id);
        inDegree[task.id]++;
      }
    }
  }

  const queue: string[] = [];
  for (const task of tasks) {
    if (inDegree[task.id] === 0) queue.push(task.id);
  }

  const result: TaskNode[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const task = tasks.find(t => t.id === id);
    if (task) result.push(task);
    for (const next of adj[id] || []) {
      inDegree[next]--;
      if (inDegree[next] === 0) queue.push(next);
    }
  }

  return result;
}
