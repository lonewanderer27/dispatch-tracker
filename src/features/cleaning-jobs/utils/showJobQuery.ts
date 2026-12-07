/**
 * The select of the one request that loads a job for the show screen: the same embeds as the edit
 * select (client, cleaners, cleaning types), plus the contact and the status. The cleaning types
 * embed carries the type name and colour in the same embed as its id, so the relation is embedded
 * once.
 */
export const SHOW_JOB_SELECT = [
  '*',
  'clients(name, company_id, companies(name))',
  'contacts(first_name, last_name, contact_no, messenger_link, whatsapp)',
  'cleaning_statuses(name, color_motif)',
  'cleaning_job_cleaning_types(cleaning_type_id, cleaning_types(name, color_motif))',
  'cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
].join(', ')
