-- New setter statuses (Dec 24, 2026). They sit beside the current ones for now;
-- moving existing leads onto them and retiring "New Leads" comes in a later step.
alter type public.setter_status add value if not exists 'Inspection Scheduled' after 'Inspection Set';
alter type public.setter_status add value if not exists 'Inspection Ran Working' after 'Inspection Ran';
alter type public.setter_status add value if not exists 'No Show/Needs Reschedule' after 'No Show';
alter type public.setter_status add value if not exists 'Not Interested Inspection Ran' after 'Not Interested';
