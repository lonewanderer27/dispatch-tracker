# 0024 Subcontractor Relationship and Profile Company

- **Ticket:** T3C-B88, T3C-S89, T3C-F90, T3C-B91, T3C-F92, T3C-F93
- **Plan:** `.claude/plans/T3C-B88-S89-F90-B91-F92-F93-Subcontractor-Relationship-And-Profile-Company.md`
- **Date:** 2026-12-21
- **Status:** Implemented

## Context

Operations needed The Tidy Team to act as a subcontractor for multiple parent companies (`Maids in Pink` and `Diamond MIP`), rather than the other way around, and needed each user profile to record which company the user works for (`profiles.company_id`) so invoice creation pre-fills `Issued by` and `Bill to` automatically without hardcoded company names.

## Decisions

1. **Many-to-many `public.company_subcontractors` join table (migration `0083`):**
   - Replaces `companies.works_for_company_id`.
   - Enforces a strict one-level hierarchy (a company with parents cannot have subcontractors, and vice versa) via trigger `company_subcontractors_enforce_no_chain` and RPCs `assign_subcontractor_company` / `assign_works_for_companies` / `save_company`.
2. **Single default company flag `companies."default"` (migration `0084`):**
   - Enforces at most one `default = true` company via trigger `companies_enforce_single_default` and partial unique index `companies_single_default_idx`.
   - Provides `set_default_company(p_company_id)` to swap the default atomically from the Companies list.
3. **Column-protected `profiles.company_id` (migration `0085`):**
   - Nullable FK to `public.companies(id)` (`on delete set null`), editable only by a Super Admin via `admin_update_profile`.
   - Exposed to the frontend via `IdentityInfo.companyId` and `useUserCompany()`.
4. **Invoice prefill mapping:**
   - `InvoiceForm` pre-fills `issued_by_company_id` from `profiles.company_id`, falling back to the company with `default = true`.
   - `buildCreateInvoiceUrlFromJobs` and `buildCreateInvoiceUrlForClient` pre-fill `Issued by` from `profiles.company_id` and automatically set `Bill to` to the parent company when the user's company works for the job's company.
