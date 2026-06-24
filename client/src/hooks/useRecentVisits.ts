import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useBreadcrumb } from '@/hooks/useBreadcrumb';

interface RecentVisit {
  path: string;
  title: string;
  timestamp: number;
}

const STORAGE_KEY = 'recent-visits';
const MAX_VISITS = 15;

function getRecentVisits(): RecentVisit[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

function addVisit(path: string, title: string): void {
  if (path === '/' || path === '/login' || path === '/register') return;

  const visits = getRecentVisits().filter(v => v.path !== path);
  visits.unshift({ path, title, timestamp: Date.now() });

  while (visits.length > MAX_VISITS) visits.pop();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
}

export function useRecentVisits() {
  const location = useLocation();
  const breadcrumbItems = useBreadcrumb(location.pathname);
  const lastPathRef = useRef('');

  useEffect(() => {
    const currentPath = location.pathname;
    if (currentPath !== lastPathRef.current) {
      lastPathRef.current = currentPath;
      const title = breadcrumbItems[breadcrumbItems.length - 1]?.title || '页面';
      addVisit(currentPath, title);
    }
  }, [location.pathname, breadcrumbItems]);

  return { getRecentVisits };
}

export { getRecentVisits };
export type { RecentVisit };
