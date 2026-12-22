-- New closer status "Retail Quote", right after "Adjuster Met Waiting".
-- Order matters: the invoice lock compares statuses, and Retail Quote sits before
-- Approved/Scope Review, so a job still needs the deposit invoice to move past Approved.
alter type public.closer_status add value if not exists 'Retail Quote' before 'Approved/Scope Review';
