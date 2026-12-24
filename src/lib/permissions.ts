export type Role = 'owner' | 'manager' | 'cashier';

/**
 * Which routes each role may open. Keep in sync with the staff permissions
 * shown on the Staff page.
 */
export const roleRoutes: Record<Role, string[] | 'all'> = {
  owner: 'all',
  manager: [
    '/dashboard', '/pos', '/sales', '/inventory', '/expenses',
    '/customers', '/reports', '/ai-insights', '/branches',
    '/restaurant', '/appointments',
  ],
  cashier: ['/pos', '/sales', '/inventory', '/appointments'],
};

export const canAccess = (role: Role, path: string) => {
  const allowed = roleRoutes[role];
  return allowed === 'all' || allowed.includes(path);
};

export const homeFor = (role: Role) => (role === 'cashier' ? '/pos' : '/dashboard');

export const roleLabel = (role: Role) => role.charAt(0).toUpperCase() + role.slice(1);
