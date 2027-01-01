# Lafeef design system — "campus ledger" (Phase 6A + 6B)

Arabic-first, editorial university-club platform. The motif is a shared
ledger under an arch: warm paper, ruled lines, numbered indexes, stamp-like
status pills and arch-topped cards. It replaces the pastel/bubbly system
entirely. Phase 6B rebuilt every president and admin page composition on the
same tokens/primitives and removed the legacy palette aliases, so the whole
app (public, auth, student, president, admin) now speaks one system.

## Tokens

Defined as RGB CSS variables in `src/app/globals.css`, exposed in
`tailwind.config.ts`. Semantic names are the only names: the Phase 6A legacy aliases (`brand`,
`coral`, `sun`, `cream`, `mist`, `lilac`, `peri`) were deleted in Phase 6B
after a grep confirmed zero class usage in `src`. The `mint`/`sky`/`blush`/
`peach` scales remain as documented category/status accent scales (AA pairs
tested), and `ink-700/800/900` remains the text scale.

| Token | Value | Use |
|---|---|---|
| `canvas` | `#f6f1e7` warm paper | page background (faint ledger ruling) |
| `surface` / `raised` | `#fffdf8` / white | cards / inputs, QR pass |
| `line` | `#ded3be` | hairlines, table rules |
| `ink-900` / `muted` | `#0c2623` / `#43534f` | text / secondary text (AA on canvas+surface) |
| `pine-700/800/900` | `#14524c/#0e3c38/#0c2e2b` | primary actions, dark rail/hero |
| `brass-500/700`, `brass-100` | `#b07c1c/#7a4d0d`, `#f3e3bc` | accents, focus, index numbers, warning tint |
| `clay-600/700`, `clay-100` | `#b23c22/#8c3220`, `#f7ddd2` | danger |
| `mint/sky/blush/peach` scales | see globals.css | status/category accents; `700` text on `100` fill is AA |

Type: IBM Plex Sans Arabic first (carries Latin), Plus Jakarta Sans as Latin
companion. Scale: `text-eyebrow`, body `text-sm/base`, `text-display-sm/md/lg/xl`.
Numbers use `tabular-nums`. Spacing: `page`, `section`, `gutter`; shell width
`max-w-shell`, reading width `max-w-reading`. Radius: `control` 10px,
`card` 16px, `panel` 20px, signature `arch` (28px top / 12px bottom).
Elevation: `shadow-card`, `shadow-ledger` (offset rule), `shadow-pop`,
`shadow-soft`. Motion: `duration-fast/base/slow`, `ease-ledger`,
`animate-rise/slide-up/fade-in/pop`; all disabled under
`prefers-reduced-motion`.

Dark mode: no toggle existed and none was added. `[data-theme="dark"]`
variable values are defined in globals.css for readiness; components using
semantic tokens will flip, hard-coded hexes (logo, charts) will not.

## Rules

- RTL: logical utilities only (`ms/me/ps/pe/start/end/text-start`),
  `dir="auto"` on user/AI text, `dir="ltr"` on email/password/numbers/week
  ids. Charts stay LTR and ship an sr-only data table.
- Colour is never the only status carrier: badges/toasts/alerts pair icon or
  dot with text; trend arrows pair with sr-only words.
- Touch targets ≥44px (`min-h-11`) except dense-row `size="sm"` buttons.
- Visible focus: 3px brass outline via globals.css; do not remove outlines.
- States: `AsyncView` (loading skeletons / error+retry), `EmptyState`
  variants (`no-data | no-results | below-threshold | no-permission`),
  toasts for mutation success/failure, inline `Alert`/`FormError` in forms.
- Copy: English code/comments/docs; Arabic only in i18n dictionaries. Add
  every new key to both `en` and `ar` (typed keys enforce parity).

## Component APIs (stable — Phase 6B should reuse, not fork)

Primitives (`src/components/ui/`), props unchanged from pre-6A unless noted:

- `Button {variant: primary|secondary|danger|ghost|ink, size: sm|md|lg, loading}` + `buttonClass(variant,size,extra)` for links.
- `Card {tone?: AccentName}`, `StatCard {label,value,hint,tone,icon}`, `StatGrid` (2-up at 360px).
- `SectionCard {title,description,actions,id}`, `SectionHeading` (`ui/Section.tsx`).
- `FilterBar {label}` — search-first filter row (`ui/FilterBar.tsx`).
- `Field {label,hint,error}`, `Input/Textarea/Select`, `inputClass`, `FormError`, `PasswordInput {label}`, `SearchInput {value,onChange,label,placeholder}`.
- `Badge {tone}`, `StatusBadge {status}` (domain status → translated stamp).
- `Alert {tone: info|success|warning|danger,title,action}`, `EmptyState {title,description,action,icon,variant}`, `ErrorState {message,onRetry}`, `Skeleton/SkeletonCard/SkeletonTable`, `StatePage {icon,title,description,actions,tone}`.
- `Modal {open,onClose,title,description,size}` (focus trap/Esc/return), `ConfirmDialog {open,title,message,confirmLabel,danger,loading,onConfirm,onCancel}`, `Dropdown {label,trigger,items,align}` (menu keyboard pattern).
- `Tabs {id,label,items,value,onChange}` + `TabPanel {id,value,active}` (roving tabindex, RTL arrows).
- `DataTable {columns,rows,rowKey,emptyTitle,emptyDescription,caption?}` — scroll region is focusable/labelled.
- `Pagination {page,pageCount,onChange,label}`, `LoadMoreButton {hasMore,loading,onClick}`.
- `ProgressBar {value,max,label,showValue}`, `Avatar {name,src,size}`, `Logo/LogoMark {tone,showArabic}`, `LanguageToggle`, `Breadcrumbs {items}`, `ToastProvider/useToast().toast(message, kind)`.
- Icons (`ui/Icon.tsx`): stroke set incl. `Globe/Pin/Clock/Qr`; decorative, pair with text or `aria-label`.

Shell/layout (`src/components/layout/`):

- `RoleShell {role}` — guard + pine rail + drawer + mobile tab bar + topbar.
- `NavList {items,pathname,unread,notificationsHref}` and
  `MobileTabBar {...,onMenu,menuLabel}` — presentational; icons keyed by
  href in `navIconFor`, labels via `NAV_LABEL_KEYS`. Add president/admin
  routes there, never keyed by English label.
- `PageHeader {title,description,actions,eyebrow?}`.
- `useUnreadCount(uid)` hook (`src/hooks/`).

Feature components: `ClubCard`, `AuthCard`, `AssessmentForm {assessment,
clubName,onSubmit}` (native radio groups; privacy copy at foot — do not
weaken), `EventCalendar`, `EventPassPanel` (token never rendered as text),
`NotificationsView` + split-out `AssignmentsPanel {uid}`, `ProfileView`,
`SupportButton`, `EmailVerificationGate`, `ClubGate` (render-prop
`(club, reloadClub)` unchanged), `ChartCard {title,description,actions,
loading,empty,emptyText,summary?}`, `SimpleBarChart/TrendChart` (sr-only
data tables built in), `MetricCard/MetricList`, `AsyncView {loading,error,
onRetry,rows}`.

## Phase 6B final state (president/admin)

- Every president route (dashboard, members, requests, events, hours,
  announcements, activities, assessments, analytics, insights,
  recommendations, settings, notifications, profile) and every admin route
  (dashboard, clubs, users/roles, categories, events, analytics, reports,
  notifications, settings) is composed from `PageHeader` (role eyebrow),
  `SectionCard`/`SectionHeading`, `StatGrid`, `FilterBar`, `DataTable`
  with `caption`, and `EmptyState` variants. Search/filter empties use
  `no-results`; suppressed analytics use `below-threshold` and never render
  suppressed values; stale-week, comparison-week and suppressed-choice
  labels render as text badges, never colour alone.
- Legacy ad-hoc styling is gone app-wide: a contract test
  (`tests/designSystem6B.test.ts`) greps `src` for `bg-white`, `text-slate-*`
  (and bg/border/ring/divide slate), `rounded-3xl`, `font-black` and the
  deleted alias classes, and for the old ad-hoc chart hexes. Remaining hex
  literals are the justified ones: logo artwork (`ui/Logo.tsx`), chart
  palette/grid/tooltip colours (`features/BarChart.tsx`, `TrendChart.tsx`,
  `utils/accent.ts` `CHART_COLORS`), the global-error fallback and the
  theme-color meta — all from the token palette above.
- Mixed components were split without behaviour change: `ItemsManager`
  (container) → `items/ItemForm`, `items/ItemsTable`, `items/ScannerPanel`;
  `AnnouncementsManager` → `announcements/AnnouncementForm`,
  `announcements/AnnouncementList`; admin clubs → `admin/AssignPresidentModal`.
  `DataTable` gained an optional `emptyVariant` prop (back-compatible).
- The admin dashboard no longer imports Firestore directly (the audit flag
  was already resolved before 6B): it reads only through `src/services/*`,
  and a contract test keeps `firebase/*` imports out of `src/app` and
  `src/components`. No API/Firestore contract, permission, pagination,
  export, QR or privacy semantics changed in 6B; the club report export
  button is now always visible on president analytics instead of only in
  the below-threshold state (same export contract).
- Charts keep their sr-only data tables; metric pickers are native
  checkbox groups in a `fieldset`; tabs always pair with `TabPanel`;
  expanders expose `aria-expanded`/`aria-controls`. New copy
  (`ui.filters`, `privacy.below.*`) exists in both `en` and `ar`.
