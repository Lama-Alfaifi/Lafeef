/**
 * Pure data-integrity audit logic, shared by the CLI script and tests.
 * Findings are report-only unless they appear in safeActions: only
 * idempotent, non-destructive fixes are ever applied automatically.
 * Duplicate presidencies/assessments need a human decision and are
 * never auto-fixed.
 */

const NOMINATION_TTL_MS = 7 * 24 * 60 * 60_000;

function groupBy(items, keyOf) {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return map;
}

const isNumber = (v) => typeof v === "number" && Number.isFinite(v);

/**
 * @param {Record<string, {id: string, data: Record<string, unknown>}[]>} collections
 * @param {number} now epoch milliseconds
 */
export function auditData(collections, now = Date.now()) {
  const clubs = collections.clubs ?? [];
  const users = collections.users ?? [];
  const assignments = collections.president_assignments ?? [];
  const assessments = collections.assessments ?? [];
  const analytics = collections.analytics ?? [];
  const attendance = collections.event_attendance ?? [];
  const events = new Map((collections.events ?? []).map((e) => [e.id, e.data]));
  const memberships = collections.club_memberships ?? [];
  const recommendations = collections.recommendations ?? [];

  const safeActions = [];

  // One presidency per user.
  const byPresident = groupBy(
    clubs.filter((c) => typeof c.data.presidentId === "string" && c.data.presidentId),
    (c) => c.data.presidentId,
  );
  const duplicatePresidencies = [...byPresident.entries()]
    .filter(([, rows]) => rows.length > 1)
    .map(([userId, rows]) => ({ userId, clubIds: rows.map((r) => r.id).sort() }));

  const userById = new Map(users.map((u) => [u.id, u.data]));
  const presidentRoleMismatches = clubs
    .filter((c) => c.data.presidentId && userById.get(c.data.presidentId)?.role !== "president")
    .map((c) => ({
      clubId: c.id,
      userId: c.data.presidentId,
      role: userById.get(c.data.presidentId)?.role ?? null,
    }));

  // Stale nominations: safe to expire (matches server behaviour).
  const staleNominations = assignments
    .filter((a) => a.data.status === "pending")
    .map((a) => ({
      id: a.id, clubId: a.data.clubId, userId: a.data.userId,
      expiresAt: isNumber(a.data.expiresAt)
        ? a.data.expiresAt
        : (isNumber(a.data.createdAt) ? a.data.createdAt : 0) + NOMINATION_TTL_MS,
    }))
    .filter((a) => a.expiresAt <= now);
  for (const a of staleNominations) {
    safeActions.push({
      type: "expire_nomination", collection: "president_assignments", id: a.id,
      patch: { status: "expired", respondedAt: now },
    });
  }

  // Duplicate weekly assessments/analytics split responses; human merge only.
  const duplicates = (rows) => [...groupBy(rows, (r) => `${r.data.clubId}_${r.data.weekId}`).entries()]
    .filter(([, group]) => group.length > 1)
    .map(([key, group]) => ({
      clubId: group[0].data.clubId, weekId: group[0].data.weekId,
      ids: group.map((g) => g.id).sort(), key,
    }))
    .map(({ key, ...rest }) => rest);
  const duplicateWeeklyAssessments = duplicates(assessments);
  const duplicateWeeklyAnalytics = duplicates(analytics);

  // Legacy attendance hours: snapshot from the event, as in the backfill script.
  const legacyAttendanceHours = [];
  for (const row of attendance) {
    if (isNumber(row.data.hoursAwarded)) continue;
    const hours = events.get(row.data.eventId)?.hours;
    const proposed = isNumber(hours) && hours > 0 && hours <= 24
      ? Math.round(hours * 100) / 100
      : null;
    legacyAttendanceHours.push({ id: row.id, eventId: row.data.eventId ?? null, proposedHours: proposed });
    if (proposed !== null) {
      safeActions.push({
        type: "backfill_attendance_hours", collection: "event_attendance", id: row.id,
        patch: { hoursAwarded: proposed, hoursSource: "legacy_event_snapshot" },
      });
    }
  }

  // Participation denominator: freeze legacy assessments once, labelled.
  const approvedCount = new Map();
  for (const m of memberships) {
    if (m.data.status === "approved") {
      approvedCount.set(m.data.clubId, (approvedCount.get(m.data.clubId) ?? 0) + 1);
    }
  }
  const analyticsByClubWeek = new Map(
    analytics.map((a) => [`${a.data.clubId}_${a.data.weekId}`, a.data]),
  );
  const denominatorIssues = [];
  for (const a of assessments) {
    if (isNumber(a.data.eligibleMembersSnapshot)) continue;
    const stored = analyticsByClubWeek.get(`${a.data.clubId}_${a.data.weekId}`);
    const fromAnalytics = isNumber(stored?.eligibleMembers) ? stored.eligibleMembers : null;
    const proposed = fromAnalytics ?? approvedCount.get(a.data.clubId) ?? 0;
    const source = fromAnalytics !== null
      ? "legacy_analytics"
      : a.data.status === "closed" ? "at_close_legacy" : "legacy_analysis_estimate";
    denominatorIssues.push({
      id: a.id, clubId: a.data.clubId, weekId: a.data.weekId,
      status: a.data.status, proposedSnapshot: proposed, source,
    });
    safeActions.push({
      type: "freeze_denominator", collection: "assessments", id: a.id,
      patch: {
        eligibleMembersSnapshot: proposed,
        eligibleSnapshotAt: now,
        eligibleSnapshotSource: source,
      },
    });
  }

  // Legacy analytics methodology gaps: report only, numbers are not rewritten.
  const legacyAnalytics = analytics
    .map((a) => {
      const issues = [];
      if (!Array.isArray(a.data.choiceResults)) issues.push("missing_choice_results");
      if (!a.data.denominatorSource) issues.push("missing_denominator_source");
      if ((a.data.methodologyVersion ?? 1) < 2) issues.push("pre_methodology_v2");
      const trends = a.data.trends ?? {};
      if (Object.values(trends).some((t) => !t?.previousWeekId)) {
        issues.push("trend_without_comparison_week");
      }
      return { id: a.id, clubId: a.data.clubId, weekId: a.data.weekId, issues };
    })
    .filter((a) => a.issues.length > 0);

  const recommendationsMissingWindow = recommendations
    .filter((r) => r.data.metricKey && (!r.data.measurementWeekId || !r.data.measurementDeadlineWeekId))
    .map((r) => ({ id: r.id, clubId: r.data.clubId, status: r.data.status }));

  return {
    generatedAt: now,
    findings: {
      duplicatePresidencies,
      presidentRoleMismatches,
      staleNominations,
      duplicateWeeklyAssessments,
      duplicateWeeklyAnalytics,
      legacyAttendanceHours,
      denominatorIssues,
      legacyAnalytics,
      recommendationsMissingWindow,
    },
    safeActions,
  };
}

/** One-line counts for CLI output. */
export function auditSummary(report) {
  return Object.fromEntries(
    Object.entries(report.findings).map(([key, rows]) => [key, rows.length]),
  );
}
