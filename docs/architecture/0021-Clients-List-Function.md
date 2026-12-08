# 0021 Clients list: one database function, one hook, state in the URL

- Ticket: T3C-F71 (follow-up)
- Plan: none (follow-up to `.claude/plans/T3C-F71-Consolidate-Clients-Contacts.md`)
- Date: 2026-12-09
- Status: implemented
- Builds on: [0004 Cleaning jobs list function](0004-Cleaning-Jobs-List-Function.md), [0014 List state in the URL](0014-List-State-In-URL.md)

## Summary

The Clients page gets one page of clients from `get_clients`. Search, sort, paging and the total count
are done in the database, as the Cleaning Jobs list does. The browser holds one page, and its search,
sort and page live in the URL.

## Why

The Clients list loaded every client, with its contacts and cleaners, and filtered and sorted them in
the browser. That does not hold up with the number of clients expected in production.

## How it works

- `get_clients(p_search, p_sort_by, p_sort_dir, p_page, p_page_size)` returns one page with the client's
  company, preferred cleaners and contacts, and `total_count` for every match. A search word must match
  the client's name or one of its contacts (`contact_search`), ignoring case; all words must match.
  Sort is by name or company. The page size is capped at 100.
- The function is `security invoker` and executable by `authenticated` only, so RLS still decides what
  a user sees.
- Web code: `src/features/clients/api/fetchClients.ts` (calls the function), `hooks/useClients.ts` (one
  React Query hook), `hooks/useClientUrlQuery.ts` (state in the URL: `q`, `sort`, `dir`, `page`, `size`),
  and the pure helpers in `utils/`.
- A save or delete invalidates `clientListKey`, so the list shows the change at once.
- The properties of the page's clients still load in one call per page (`useClientProperties`).

## Known limits

- The list filters by search text and by company (`company` in the URL, a multi-select). Other filters,
  such as the preferred cleaner, can be added the way the Cleaning Jobs list adds its filters.
- Search matches the text of every contact of every client, so it reads all contacts on a search. At
  2,000 clients a search took about 70 ms locally.
