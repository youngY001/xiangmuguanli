import useAuthStore from '@/stores/authStore';

export type ModuleAction = 'create' | 'read' | 'update' | 'delete' | 'manage';

export function usePermission() {
  const hasModuleAccess = useAuthStore((s) => s.hasModuleAccess);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';

  return {
    isAdmin,
    canAccess: hasModuleAccess,
    can: (module: string, action: ModuleAction) => {
      if (isAdmin) return true;
      return hasPermission(module, action);
    },
    canAny: (module: string, actions: ModuleAction[]) => {
      if (isAdmin) return true;
      return actions.some(action => hasPermission(module, action));
    },
    canAll: (module: string, actions: ModuleAction[]) => {
      if (isAdmin) return true;
      return actions.every(action => hasPermission(module, action));
    },
  };
}
