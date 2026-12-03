-- Local development seed: companies. NEVER run against a hosted project.

-- Reference data: the companies we operate under, each with its pill colour (0029_color_motifs.sql).
-- Safe to run more than once: a re-run resets the colours to these values.
insert into public.companies (name, color_motif) values
  ('The Tidy Team', 'red'),
  ('Total Home Care', 'cyan'),
  ('Maids in Pink', 'magenta'),
  ('Diamond MIP', 'blue')
on conflict (name) do update set color_motif = excluded.color_motif;
