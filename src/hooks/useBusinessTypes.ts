import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { normalizeBusinessTypes } from '@/lib/businessTypes';

/** The signed-in user's selected business types (empty when none chosen). */
export const useBusinessTypes = () => {
  const { user } = useAuth();
  const [types, setTypes] = useState<string[]>([]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    supabase
      .from('profiles')
      .select('business_types')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setTypes(normalizeBusinessTypes(data?.business_types));
      });
    return () => { cancelled = true; };
  }, [user]);

  return types;
};
