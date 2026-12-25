-- Removes test and demo cases. Run in the Supabase SQL Editor (not a migration).
--
-- 1. Cases made by the demo seed script (npm run seed:demo): their contact is "Demo family".
-- 2. Cases made while testing the app, named "TEST - delete me ...".
--
-- Deleting a case also deletes its documents' records, contact details, messages,
-- activity and access log (they cascade).
--
-- NOTE: uploaded files are NOT removed by this. Supabase stores them separately and
-- deleting rows with SQL would leave the files behind. To remove test files, open
-- Storage -> case-documents in the dashboard and delete the folders by hand.

delete from cases
where id in (select case_id from case_contacts where contact_name = 'Demo family')
   or person_name like 'TEST - delete me%';
