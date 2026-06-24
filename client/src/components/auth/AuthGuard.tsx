import { type FC, type ReactNode } from 'react';
import { usePermission, type ModuleAction } from '@/hooks/usePermission';

interface AuthGuardProps {
  module: string;
  action?: ModuleAction;
  actions?: ModuleAction[];
  requireAll?: boolean;
  fallback?: ReactNode;
  children: ReactNode;
}

const AuthGuard: FC<AuthGuardProps> = ({
  module,
  action,
  actions,
  requireAll = false,
  fallback = null,
  children,
}) => {
  const { can, canAny, canAll } = usePermission();

  if (action) {
    return can(module, action) ? <>{children}</> : <>{fallback}</>;
  }

  if (actions) {
    const hasAccess = requireAll ? canAll(module, actions) : canAny(module, actions);
    return hasAccess ? <>{children}</> : <>{fallback}</>;
  }

  return <>{children}</>;
};

export default AuthGuard;
