import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import type { Role } from '@/lib/permissions';

/**
 * The signed-in user's role, matched from the staff list by email.
 * Defaults to owner when nothing matches (the account holder).
 */
export const useRole = () => {
  const { user } = useAuth();
  const [role, setRole] = useState<Role>('owner');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.email) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    supabase
      .from('staff')
      .select('role')
      .eq('email', user.email)
      .limit(1)
      .then(({ data }) => {
        if (cancelled) return;
        const found = data?.[0]?.role;
        setRole(found === 'manager' || found === 'cashier' ? found : 'owner');
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  return { role, loading };
};
