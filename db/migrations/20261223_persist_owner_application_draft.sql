-- Persist the owner's application draft with the pre-application payment.
-- This prevents loss of business details if the applicant refreshes or returns later.
ALTER TABLE business_application_payments ADD COLUMN IF NOT EXISTS business_name text;
ALTER TABLE business_application_payments ADD COLUMN IF NOT EXISTS business_description text;
ALTER TABLE business_application_payments ADD COLUMN IF NOT EXISTS business_location text;
