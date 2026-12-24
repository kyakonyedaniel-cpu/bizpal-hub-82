import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { normalizeBusinessTypes, resolveActiveBusiness } from '@/lib/businessTypes';

const STORAGE_KEY = 'smartbiz-active-business-type';

interface BusinessContextType {
  /** All business types on the signed-in user's profile. */
  businessTypes: string[];
  /** Selected business for filtering, or null for "all businesses". */
  activeBusinessType: string | null;
  setActiveBusinessType: (type: string | null) => void;
  loading: boolean;
}

const BusinessContext = createContext<BusinessContextType>({
  businessTypes: [],
  activeBusinessType: null,
  setActiveBusinessType: () => {},
  loading: true,
});

export const useBusiness = () => useContext(BusinessContext);

export const BusinessProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [businessTypes, setBusinessTypes] = useState<string[]>([]);
  const [activeBusinessType, setActiveState] = useState<string | null>(() => {
    try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setBusinessTypes([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    supabase
      .from('profiles')
      .select('business_types')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const available = normalizeBusinessTypes(data?.business_types);
        setBusinessTypes(available);
        setActiveState(prev => resolveActiveBusiness(prev, available));
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  const setActiveBusinessType = (type: string | null) => {
    setActiveState(type);
    try {
      if (type) localStorage.setItem(STORAGE_KEY, type);
      else localStorage.removeItem(STORAGE_KEY);
    } catch { /* storage unavailable */ }

    // Choosing a business that is not on the profile yet adds it, so its
    // records and module (Restaurant/Appointments) work straight away.
    if (type && user && !businessTypes.includes(type)) {
      const next = normalizeBusinessTypes([...businessTypes, type]);
      setBusinessTypes(next);
      supabase
        .from('profiles')
        .update({ business_types: next })
        .eq('user_id', user.id)
        .then(({ error }) => {
          if (error) setBusinessTypes(businessTypes);
        });
    }
  };

  return (
    <BusinessContext.Provider value={{ businessTypes, activeBusinessType, setActiveBusinessType, loading }}>
      {children}
    </BusinessContext.Provider>
  );
};
