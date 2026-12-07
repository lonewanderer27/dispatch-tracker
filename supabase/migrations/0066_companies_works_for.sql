-- 0066_companies_works_for: which company a subcontractor company works for (T3C-B59).

-- NULL means a direct company. A value means a subcontractor of that company. Existing rows stay NULL.
-- The existing companies policies (has_permission ... 'update') decide who may change it: Admin and
-- Super Admin, not User. on delete restrict: a company with subcontractors cannot be deleted first.
alter table public.companies
  add column works_for_company_id uuid
    constraint companies_works_for_company_id_fkey
    references public.companies (id) on delete restrict,
  add constraint companies_not_own_subcontractor
    check (works_for_company_id is null or works_for_company_id <> id);

-- Finding a company's subcontractors.
create index companies_works_for_company_id_idx
  on public.companies (works_for_company_id);
