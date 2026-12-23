-- Allow a KES 100 pre-application payment to exist before a business record is created.
ALTER TABLE business_application_payments ALTER COLUMN business_id DROP NOT NULL;
ALTER TABLE business_application_payments ADD COLUMN IF NOT EXISTS consumed_at timestamptz;
