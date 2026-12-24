-- Separate records per selected business type.
-- Existing rows are backfilled to each user's first selected business type;
-- rows for users without a selection stay NULL (visible under "All businesses").

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS business_type TEXT;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS business_type TEXT;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS business_type TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS business_type TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS business_type TEXT;
ALTER TABLE public.restaurant_tables ADD COLUMN IF NOT EXISTS business_type TEXT;

UPDATE public.products t SET business_type = p.business_types[1]
FROM public.profiles p
WHERE p.user_id = t.user_id AND t.business_type IS NULL AND cardinality(p.business_types) > 0;

UPDATE public.sales t SET business_type = p.business_types[1]
FROM public.profiles p
WHERE p.user_id = t.user_id AND t.business_type IS NULL AND cardinality(p.business_types) > 0;

UPDATE public.expenses t SET business_type = p.business_types[1]
FROM public.profiles p
WHERE p.user_id = t.user_id AND t.business_type IS NULL AND cardinality(p.business_types) > 0;

UPDATE public.customers t SET business_type = p.business_types[1]
FROM public.profiles p
WHERE p.user_id = t.user_id AND t.business_type IS NULL AND cardinality(p.business_types) > 0;

UPDATE public.appointments t SET business_type = COALESCE(t.business_type, 'salon-beauty')
WHERE t.business_type IS NULL;

UPDATE public.restaurant_tables t SET business_type = COALESCE(t.business_type, 'restaurant')
WHERE t.business_type IS NULL;

CREATE INDEX IF NOT EXISTS products_user_business_idx ON public.products (user_id, business_type);
CREATE INDEX IF NOT EXISTS sales_user_business_idx ON public.sales (user_id, business_type);
CREATE INDEX IF NOT EXISTS expenses_user_business_idx ON public.expenses (user_id, business_type);
CREATE INDEX IF NOT EXISTS customers_user_business_idx ON public.customers (user_id, business_type);
