# CMS specification

Dear World’s CMS is the internal workspace for reviewing thoughts, managing client accounts and assigning staff permissions. Pages live under `/cms` and APIs under `/api/cms`. Update this document when changing a CMS contract.

## Access and navigation

Staff sign in with a username and password. Protected pages validate the CMS session on the server before rendering. APIs independently check the active account and its current permissions. Effective scopes combine the account’s roles. System accounts and roles are protected from ordinary administration.

To test CMS sign-in with Docker in pre-production, run `cms:seed` with the Compose `tools` service. It uses `DATABASE_URL` from `.env.docker` to reach the same Neon `pre-production` branch as the app. It creates the system `admin` on first run and updates its password from `CMS_INITIAL_ADMIN_PASSWORD` on subsequent runs. The local proxy supplies `X-Real-IP` and CMS sign-in uses the localhost Turnstile widget.

`services/constant.ts` defines page paths. `services/permission.ts` defines permission keys, module actions, protected-route rules and landing priority. Each protected page uses `createProtectedPage` and receives its resolved permissions. The sidebar and action controls use those same rules. The landing order is Dashboard, Submissions, Content filters, Client users, Rate-limited IPs, Accounts, then Roles. Staff without access to any module see the no-access state.

| Page | Purpose |
| --- | --- |
| `/cms` | Dashboard, subject to `dashboard.show` |
| `/cms/submissions` and `/cms/submissions/detail` | Review, create, moderate and delete thoughts |
| `/cms/content-filters` | Manage blocked keywords and regular expressions |
| `/cms/client-users` and `/cms/client-users/detail` | Search client accounts and manage their status |
| `/cms/ip-limits` | View and remove active website and CMS authentication IP limits |
| `/cms/accounts` and `/cms/accounts/detail` | Manage staff accounts, role assignments and password resets |
| `/cms/roles` and `/cms/roles/detail` | Configure roles from the permission catalog |
| `/cms/profile` and `/cms/profile/change-password` | View the signed-in identity and change its password |
| `/cms/general` | Set the interface language |
| `/cms/login` | Sign in or redirect an authenticated user to their landing page |

Detail pages create a record when the URL has no ID and load an existing record with `?id=...`. The server provides the initial identity to the provider-scoped CMS store. Logout and session expiry clear private query state. Cross-tab logout returns other CMS tabs to sign-in.

Protected routes can show a shared loading header while the destination renders. The shared sidebar stays interactive, and the destination checks the session and route permissions before rendering protected content.

## Module behavior

**Dashboard.** Summary cards count total, publicly visible, awaiting inspection, valid and invalid thoughts. Counts use creation dates and current moderation state. Publicly visible overlaps with valid. Metric links require permission to view submissions and carry the relevant status or validity filters. Summary and trend load independently. Both use calendar periods in the browser’s time zone. The trend fills empty intervals and offers an accessible data table.

**Submissions.** Staff can filter by description, publication status, validity and screening status. The CMS record API includes `moderateState`. The Screening status column uses a gray tag for `uncheck`, blue for `layer_2_checked`, and purple for `layer_3_checked`. The filter uses the optional `moderateState` query parameter and combines with the other filters before counting and pagination. Changing or clearing it returns the list to page 1. Combine `layer_3_checked` with `need-inspect` to find thoughts sent to staff review by Safeguard. Coordinates link to the public map, where ordinary visibility checks apply. Creation accepts description, coordinates and initial state. Existing content, coordinates, weather and provenance are read-only. Publication and validity have independent permissions. Deletion requires `submission.delete`.

New thoughts default to `published` and `need-inspect`. Before creating or moderating thoughts into a published, non-valid state, the CMS UI confirms the affected count using the records and changes it displays. Confirming sends one request, and canceling sends none. The APIs enforce session, permissions and validation, and ignore the legacy `confirmPublish` field. Bulk moderation accepts deduplicated IDs and exactly one status or validity change. Bulk moderation and deletion are atomic.

Both thought creation routes use the free Open-Meteo API for non-commercial weather lookups. [Open-Meteo API terms](https://open-meteo.com/en/terms)

Submission list and detail records include `rejectReason` as a nullable string. The Rejection reason column shows a preview, and the detail form shows the full text. Staff with `submission.update` can change or clear the reason through the existing detail PATCH, alongside any status or validity changes they have permission to make. A blank reason is saved as `null`. Updates that omit the field preserve the current reason, including bulk moderation. Editing only the reason skips publication confirmation. The reason is private to the CMS.

The automatic jobs take thoughts from both client and CMS that are `published` and `need-inspect`. Omni moves `uncheck` to `layer_2_checked`. It makes flagged thoughts `unpublished` and `invalid`. Safeguard moves eligible `layer_2_checked` thoughts to `layer_3_checked`. `allow` sets `valid`, `reject` sets `unpublished` and `invalid`, and `review` leaves the thought for staff inspection. For applied verdicts, Omni writes `Layer 2` to `updatedBy` and Safeguard writes `Layer 3`. Safeguard retries thoughts with missing, invalid, or duplicate results on a later run. The stage records which check ran, including verdicts that reject. Existing records start at `uncheck` and previously valid thoughts remain public. Both jobs skip records edited or deleted after they read the batch. On a failed request, eligible thoughts keep their states for the next run. Staff moderate directly under the existing permissions.

On rejection, Omni saves the flagged category names separated by a comma and space. Safeguard saves the original `message.reasoning` string from the batch response on every thought it rejects or sends to staff review. When the provider supplies no reason, the job applies the verdict and preserves any existing reason.

Vercel Schedules calls `POST /api/internal/moderation/omni` every 30 minutes and `POST /api/internal/moderation/safeguard` every 15 minutes. The route checks the bearer `CRON_SECRET` before running either job. Set the relevant provider API key and enable flag in the Vercel Production environment. The schedule can run Safeguard every five minutes on Pro by changing its expression in `vercel.json`. Check the execution history in Schedules and the batch result in Runtime Logs. Run `pnpm submissions:moderate` or `pnpm submissions:moderate:safeguard` for manual execution.

The Safeguard policy rejects bare transactional instructions and crude one-liners written for laughs or shock. It accepts personal memories and observations about food or bodily experiences when the thought provides meaningful context. Unclear cases go to staff review.

**Content filters.** Each tab searches through the API and shows up to 100 rule tags per page. Both lists and CSV exports show the newest rules first, using descending ID when creation times are equal. Regex searches the displayed `/pattern/flags` label as literal text. Only the active tab fetches its list. The URL uses `tab=regex` for Regex and defaults to Keyword. Keyword uses `page` and `search`, and Regex uses `regexPage` and `regexSearch`. Searches return their own tab to page 1. Use `contentFilter.show` for the page and lists. The Content filters row in the role matrix groups the extra permissions `contentFilter.filterKeywordCreate`, `contentFilter.filterKeywordDelete`, `contentFilter.filterRegexCreate` and `contentFilter.filterRegexDelete`. The CMS translates the previous permission keys when reading roles and resolving session scopes. Saving a role from the CMS writes the current keys. When checking a thought, keyword rules match whole words or phrases, ignoring case and whitespace differences within phrases while preserving accents. Unicode letters, combining marks, numbers and underscores count as part of a word. Regex rules use RE2 syntax and accept the optional flags `i`, `m` and `s`. After applying the schema, import [`scripts/content-filter-keywords.csv`](../scripts/content-filter-keywords.csv) in the Keyword tab and [`scripts/content-filter-regexes.csv`](../scripts/content-filter-regexes.csv) in the Regex tab to load the starter rules. The regex file covers links, public domains, email addresses and common obfuscations.

Run the CMS and both thought creation routes in one Node.js process so they share the in-memory rule cache. A successful rule change invalidates the cache after commit. The next thought check loads and compiles the rules, and concurrent checks share that load. With a loaded cache, filtering makes no database queries. Restart the process after editing rules directly in the database. The filter uses Aho–Corasick for keywords and groups regex candidates by flags with RE2Set.

The CMS creation API checks session, input and permissions before checking content. A match returns 422 with `code: "invalid_content"`, `matchedKeywords` and `matchedFragments`. The editor shows keywords and regex matches together as bordered tags that wrap, and preserves the form. When the filter is unavailable, the API can save with `unpublished` and `need-inspect` and return the normal creation response. Changes only apply to new thoughts.

PostgreSQL stores rules in `content_filter_keywords` and `content_filter_regexes`.

The starter keyword file contains 1,058 literal rules drawn from the Vietnamese list by Blue Eyes and the English list by David Sojevic, with additional Vietnamese slang and abbreviations. It omits entries with clear everyday uses, such as `óc chó` and `jelly donut`. Each CSV row is a complete rule. For example, `chó má` matches the consecutive words `chó` and `má` with whitespace between them. The filter applies these rules to thoughts in any language. [Vietnamese list](https://github.com/blue-eyes-vn/vietnamese-offensive-words/blob/main/vn_offensive_words.txt) · [English list](https://github.com/dsojevic/profanity-list/blob/main/en.txt) · [MIT notices](../LICENSE)

The page header shows CSV actions for the active tab. The compact add form and rule list use the CMS `rounded-lg` radius (8px). They use a 2/8 split on desktop and stack on narrow screens. Both tabs offer a template and a full export in UTF-8 CSV with BOM. Export reads the current list and includes every rule in the tab. The keyword header is `keyword`. The regex template uses `pattern,flags`, with a blank flag cell meaning no flags. Regex export adds `matchMode`. Imports without the mode column use `text`. The `link` mode requires a named `fragment` group, and `public_domain` also requires `host`. Each data row represents one rule. Export adds a protective tab to formula-like text, and the regex export format escapes a literal leading tab so reimport preserves the stored pattern.

Template downloads and export require page access. Upload requires the create permission for the selected rule type. It accepts a `text/csv` request body up to 1 MiB, with up to 5,000 keyword rows or 1,000 regex rows. Blank rows are ignored. An invalid row prevents the entire import. The response reports line numbers and localized error keys where available. A valid import appends new rules and skips duplicates using the existing unique keys. It returns `{ added, skippedDuplicates }`. The upload dialog stays open and shows the added and skipped counts. An import that adds at least one rule invalidates the cache after commit.

**Client users.** The list supports email search and a status filter. Existing email and password are read-only. Creating an account, changing its status, deleting it and revoking a ban each require the corresponding permission. Choosing a non-default initial status also requires status-change permission. A verified account retains its verification. Client status audit fields identify the latest change and its CMS actor when available.

When the CMS creates an unverified client, the shared verification sender checks email DNS and requests delivery of the [Dear World verification email](client-auth.md#authentication-api) through Resend. The email loads its logo and banner from public HTTPS URLs on `dearworld.space`. A send failure returns `emailError: true` with the created record.

The detail panel places the account email, reference and status above two sections titled Email verification and Activity and limits. Narrow screens stack the sections and move the status below the account identity. The status dropdown is at most `14rem` wide in both the detail and creation forms.

**Rate-limited IPs.** Website is the default tab and lists active client sign-in and registration limits, including the account creation quota. CMS lists active rolling limits for staff sign-in per IP and per IP plus username. Each tab groups its active limits into one row per IP, shows the latest retry and expiry dates in that group and uses the earliest contributing record creation time. The dates show time remaining as of the last fetch. Reload the page or submit Search to refresh an unchanged query. Website searches by IP and CMS searches by IP or a username with an active limit. Each tab keeps its own search and pagination in the URL.

`ipLimit.show` grants page and list access. Removing restrictions also requires `ipLimit.delete`. After confirmation, the API deletes all counters it can identify for that IP in the selected tab, including counters below the threshold. In both tables future requests record normalized IPs alongside the existing hashed keys. For CMS, each new login counter also records its IP grouping key and, for a pair, the normalized username. Older website records can display a hash and an estimated creation time. Older CMS counters become identifiable when a subsequent request supplies the missing information. Legacy CMS username counters that have yet to be matched continue to expire under the rolling window. CMS login clears expired CMS rows.

**Accounts and roles.** Staff accounts can hold multiple roles. Account creation and editing use session-authorized role options. Password reset has its own permission. Deactivation and administrative password reset revoke sessions. A self-service password change requires the current password and revokes other sessions. Roles assign code-defined permissions through a module matrix with standard actions and module-specific extras. Assigned roles are protected from deletion.

### Dashboard periods

Dashboard summary offers seven days, thirty days and all time. Trend has its own thirty-day and all-time options. Both default to thirty days. All-time trend uses daily buckets through ninety calendar days of history and monthly buckets thereafter, including the current partial interval. Links from summary cards transfer moderation filters only. The chart and its data table report the same counts.

## Lists and forms

Each paginated CRUD table owns its header, any breadcrumbs, columns, row actions, selection and table composition. Use `useCRUDPage` for list queries, URL state and deletion. Committed search, filters, page and page size survive navigation. Search and filter changes return to the first page. Empty results use page 1. Deletion clamps the current page to the available range.

Pass the CRUD query's `fetching` state to the table's `loading` prop. The table shows its loading row during requests, including background refreshes of cached results. With no request in progress, the table shows the available rows or its empty state. React Query treats successful reads as fresh for 30 seconds.

Every CRUD table declares `createdAt` immediately before Actions. Use `common.createdAt` and `formatDateTime` for `HH:mm dd/MM/yyyy` in the browser time zone. Center the Actions heading and cells. Navigation uses links and mutations use buttons. Icon controls need localized tooltips and accessible names.

Forms use React Hook Form and shared Yup schemas. Keep labels, field errors, focus handling and pending states accessible in both languages. Detail pages and Content filters use the same loading indicator for the initial request and later refreshes. A detail form hydrates for its record identity and restores pending edits when it reappears after a refresh. Destructive actions require confirmation. Failed mutations preserve user input or selection. The UI owns confirmation, query invalidation, navigation and logout broadcasting.

The content filter forms and API share validation from `services/schemas.ts`. The module’s form value types are inferred from those schemas and exported from `services/cms/content-filters/types.ts`.

The CMS sets `--cms-control-height` to `36px` on `.cms` and `.cms-popup`, including dialogs rendered through a portal. Inputs, buttons and selects use this height by default. Use an explicit size variant, a height utility or component CSS for a control that needs a different height. Checkboxes keep their compact size, and multiselects use the default as a minimum so selected values can wrap.

### Search, selection and dialogs

Search keeps the draft in the input. After 350 ms it commits the trimmed value using history replacement. Manual submission cancels the timer and can refresh an unchanged query. Pagination and filter changes push history entries. Browser navigation restores the controls and cancels stale drafts.

Table selection is controlled by the page. Select All applies to eligible rows. Bulk actions receive the selected records, and built-in deletion receives their IDs. Cancellation, failed requests and a callback returning `false` preserve selection. A successful operation clears it. Row links remain keyboard accessible independently of selection.

CMS confirmation dialogs use the shared modal controls. Keep focus inside the active dialog, prevent duplicate submissions during pending callbacks and restore focus to the opener on close. Localize dialog actions, field errors, tooltips and accessible labels through the CMS message catalog.

### Permission editing

The role matrix groups Show, Create, Update, Delete and extra permissions by module. A module toggle changes that module’s available permissions and preserves the others. System roles are read-only. The protected system account is excluded from lists and ordinary detail, update, reset and deletion operations. The role-options endpoint supports account forms without granting access to the Roles management page.

## API and service contracts

CMS components call named functions from `services/cms/<module>/index.ts`. Service modules own endpoint URLs, HTTP methods, ID encoding and payloads, accept optional `ApiRequestOptions`, and keep response types in `types.ts`. Server helpers in `app/api/_handlers/` enforce session, permission and trusted-origin requirements.

| Resource under `/api/cms` | Operations |
| --- | --- |
| `auth` | POST login, logout and change-password |
| `dashboard` | GET summary and trend with period and time zone |
| `accounts`, `roles` | GET lists and details, POST creation and bulk deletion, PATCH updates. Accounts also support POST password reset by ID. |
| `nopermission/options/roles` | GET assignable roles with a valid CMS session |
| `submissions` | GET lists and details, POST creation, PATCH moderation, POST bulk moderation and deletion |
| `content-filters` | GET `?kind=keyword&page=1&search=` or `?kind=regex&page=1&search=` for paginated lists, GET without `kind` for the full `{ keywords, regexes }` used by CSV export, POST creation by `kind`, POST deletion at `[kind]/[id]/delete`, POST CSV import at `[kind]/import` |
| `client-users` | GET lists and details, POST creation, PATCH status, POST revoke-ban by ID and bulk deletion |
| `ip-limits` | GET `[source]` with `page`, `pageSize` and `search`, POST `[source]/[id]/delete` to reset the IP group. Source is `website` or `cms`. |

Paginated APIs return `{ items, metadata: { page, pageSize, total, totalPages } }` using the shared pagination types. Pages are 1-based. Empty results have zero items and one page. CMS records expose ISO creation timestamps. Staff changes to submissions, roles and accounts record the updater and update time. Audit values are for display and traceability. Authorization uses the active session.

API errors carry a localized error key and can include field errors. Forms map field errors to their inputs. A protected 401 ends the CMS session in the UI. A 403 reports missing permission. Server permission checks apply to direct requests as well as actions initiated by the UI.

The app-wide error screens open a report draft addressed to `support@dearworld.space`.
