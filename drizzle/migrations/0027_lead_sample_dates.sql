ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS sample_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS sample_viewed_at timestamptz;