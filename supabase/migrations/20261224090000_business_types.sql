-- Business types chosen at sign-up / in Settings (roadmap phase 7).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS business_types TEXT[] NOT NULL DEFAULT '{}';

-- New profiles inherit any business types passed as sign-up metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, business_types)
  VALUES (
    NEW.id,
    COALESCE(
      (
        SELECT array_agg(elem)
        FROM jsonb_array_elements_text(COALESCE(NEW.raw_user_meta_data -> 'business_types', '[]'::jsonb)) AS elem
        WHERE elem IN (
          'retail-shop', 'supermarket', 'restaurant', 'pharmacy', 'wholesale',
          'boutique', 'salon-beauty', 'electronics', 'hardware', 'other'
        )
      ),
      '{}'
    )
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
