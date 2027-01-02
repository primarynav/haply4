-- The site says dating is off until you turn it on. New rows now start that way.
-- Existing members keep whatever they have.
alter table public.profiles alter column dating_on set default false;
