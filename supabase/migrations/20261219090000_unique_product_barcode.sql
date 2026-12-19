-- One barcode per user: POS looks a scanned barcode up expecting a single
-- product, so duplicates make the lookup fail. Products without a barcode
-- are ignored by the partial index.
-- Note: if duplicate barcodes already exist, clean them up first or this
-- index creation will fail.
CREATE UNIQUE INDEX IF NOT EXISTS products_user_barcode_unique
  ON public.products (user_id, barcode)
  WHERE barcode IS NOT NULL;
