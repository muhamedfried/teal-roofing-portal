-- "Final Walkthrough" is now "Release Depreciation" (same place: after Installed).
-- Renaming the enum value moves every job that had it. Old activity entries keep the old name as history.
alter type public.closer_status rename value 'Final Walkthrough' to 'Release Depreciation';
