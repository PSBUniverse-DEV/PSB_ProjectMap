/**
 * Client Helpers — projectMap.data.js
 *
 * Runs in the browser. Helper functions for your View.
 * NO database calls here — that belongs in projectMap.actions.js.
 *
 * WHAT TO PUT HERE:
 *   - Constants (column definitions, tab lists, default values)
 *   - Form builders (createEmptyForm, createFormFromRow)
 *   - Normalizers (trimming strings, converting nulls)
 *   - Display mappers (DB row → table-friendly object)
 *   - Batch helpers (tracking pending creates/updates/deletes)
 *
 * SSO NOTE:
 *   Client-side session data is available via useAuth() hook.
 *   Do NOT store auth tokens or session data here — that's
 *   handled centrally by the SSO cookie (psb_session).
 */

export function resolveRunStatusOptions(runStatuses = []) {
  return (Array.isArray(runStatuses) ? runStatuses : [])
    .filter((status) => status?.is_active !== false)
    .map((status) => status?.status_name)
    .filter(Boolean);
}

export function getRunStatusColor(statusName, runStatuses = []) {
  if (!statusName) return "#6b7280";
  const found = runStatuses.find((s) => s.status_name === statusName);
  return found?.display_color || "#6b7280";
}

// Runs store their status NAME. The run statuses the app relies on also have a
// fixed system_key (draft, planned, scheduled, in_progress, completed,
// cancelled) that never changes, so they can be renamed in setup.

// Edit rights from loadProjectStatusTabAccess (editableProjectStatusIds /
// editableRunStatusNames). The server actions enforce them (see "Edit Access"
// in projectMap.actions.js); the screens use these to hide edit controls on
// view-only projects and runs. A missing access object means no restriction.

/** True when the user may change projects in this project status. */
export function canEditProjectStatusId(access, statusId) {
  if (!access) return true;
  const editableIds = access.editableProjectStatusIds || [];
  // A project with no status can be changed by anyone who may edit some
  // project status, so it can be given one (same rule as canEditProjectStatus).
  if (statusId == null) return editableIds.length > 0;
  return editableIds.includes(String(statusId));
}

/** True when the user may change runs in this run status (runs store the status name). */
export function canEditRunStatusName(access, statusName) {
  if (!access) return true;
  return Boolean(statusName) && (access.editableRunStatusNames || []).includes(statusName);
}

/**
 * True when the user may comment and add files (Role Tabs → "Comments & Files":
 * every role but e.g. Viewer), also where they cannot edit. No access = yes.
 */
export function canCommentAndAttach(access) {
  if (!access) return true;
  return access.canCommentAndAttach === true;
}

/** True for a file this user added, while they may still comment and attach. */
export function isOwnFile(access, file) {
  const userId = access?.user?.userId;
  return canCommentAndAttach(access) && userId != null && file?.created_by != null && String(file.created_by) === String(userId);
}

/** Name of the run status with this system_key, or "". */
export function runStatusNameByKey(runStatuses = [], key) {
  return runStatuses.find((s) => s.system_key === key)?.status_name || "";
}

/** system_key of the run status with this name, or "". */
export function runStatusKeyByName(runStatuses = [], name) {
  return runStatuses.find((s) => s.status_name === name)?.system_key || "";
}

/**
 * Run statuses that end a run: the ones with "Finished" ticked in Project Map
 * Setup (proj_s_run_status.is_finished). Runs in these statuses are
 * "finished"; every other run status is "open". Pages load finished runs only
 * when asked (loadRuns statusScope in projectMap.server.js).
 */
export function isFinishedRunStatus(status) {
  return status?.is_finished === true;
}

/** Names of the run statuses that end a run (runs store their status by name). */
export function getFinishedRunStatusNames(runStatuses = []) {
  return (Array.isArray(runStatuses) ? runStatuses : []).filter(isFinishedRunStatus).map((s) => s.status_name);
}

/**
 * Where a run stands against its date, for the Run Calendar. Worked out on
 * the fly, never stored. `todayKey` is the viewer's date as "YYYY-MM-DD".
 * - finished: its run status has "Finished" ticked in Setup (isFinishedRunStatus)
 * - onTrack: not finished, dated today or later
 * - behind: not finished, dated before today
 * - rescheduled: run_date differs from original_run_date (can be true together with onTrack or behind)
 */
export function getRunScheduleState(run, runStatuses = [], todayKey) {
  const finished = getFinishedRunStatusNames(runStatuses).includes(run?.status);
  const runDate = String(run?.run_date || "").slice(0, 10);
  const originalDate = String(run?.original_run_date || "").slice(0, 10);
  return {
    finished,
    onTrack: !finished && Boolean(runDate) && runDate >= todayKey,
    behind: !finished && Boolean(runDate) && runDate < todayKey,
    rescheduled: Boolean(runDate) && Boolean(originalDate) && runDate !== originalDate,
  };
}

/**
 * A date as "Oct 19, 2026" (Mon DD, YYYY), the one format Project Map shows.
 * A plain date ("2026-10-19") is read as that calendar day, so it never shows
 * a day early in US time zones; a full timestamp uses the viewer's time zone.
 * Empty or unreadable values return `empty`.
 */
export function formatDisplayDate(value, empty = "—") {
  if (!value) return empty;
  const text = String(value);
  const dateOnly = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(text);
  if (Number.isNaN(date.getTime())) return empty;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Project Map page addresses, as in index.js routes and as Card Module Setup
// stores them in psb_s_appcard.route_path. Each page opens only for roles that
// have its card (loadPageAccess in projectMap.server.js).
export const PROJECT_MAP_PAGES = {
  map: "/project-map",
  setup: "/project-map/setup",
  asanaImport: "/project-map/asana-import",
  runMaster: "/project-map/run-master",
  calendar: "/project-map/calendar",
  analytics: "/project-map/analytics",
};

export function formatRunCode(runNumber) {
  if (runNumber == null) return null;
  return `PSBR-${String(runNumber).padStart(6, "0")}`;
}

/**
 * Formats the full building-description inputs (roof style, three dimensions,
 * framing gauge) into the single stored string used everywhere in the app:
 *   "{Vertical Roof} {20' x 30' x 12'} {14 Ga}"
 *
 * Each brace-delimited segment is "—" when its corresponding input is empty,
 * and the whole call returns null when nothing at all was entered so callers
 * can omit the field entirely.
 *
 * Storage format (what goes into proj_t_projects.dimension):
 *   {roof} {W x L x H} {gauge}
 *
 * Example:
 *   formatProjectDescription("Vertical Roof", "20", "30", "12", "14 Ga")
 *     -> "{VERTICAL ROOF} {20' x 30' x 12'} {14 GA}"
 *   formatProjectDescription("", "20", "30", "12", "")
 *     -> "{—} {20' x 30' x 12'} {—}"
 *   formatProjectDescription("", "", "", "", "")
 *     -> null
 */
export function formatProjectDescription(roofStyle, width, length, height, framingGauge) {
  const hasWidth = width !== "" && width != null;
  const hasLength = length !== "" && length != null;
  const hasHeight = height !== "" && height != null;
  const hasAnyDimension = hasWidth || hasLength || hasHeight;
  // Roof style and framing gauge are normalized to UPPERCASE so every
  // surface (storage + all displays) shows them capitalized consistently.
  const roofTrimmed = roofStyle && roofStyle.trim();
  const gaugeTrimmed = framingGauge && framingGauge.trim();
  const hasRoofStyle = !!roofTrimmed;
  const hasFramingGauge = !!gaugeTrimmed;

  if (!hasAnyDimension && !hasRoofStyle && !hasFramingGauge) return null;

  const fmtNum = (v) => {
    if (v === "" || v == null) return "—";
    const n = Number(v);
    if (!Number.isFinite(n)) return "—";
    return `${n % 1 === 0 ? n.toFixed(0) : n}'`;
  };

  const dimensionSegment = `${fmtNum(width)} x ${fmtNum(length)} x ${fmtNum(height)}`;
  const roofSegment = hasRoofStyle ? roofTrimmed.toUpperCase() : "—";
  const gaugeSegment = hasFramingGauge ? gaugeTrimmed.toUpperCase() : "—";

  return `{${roofSegment}} {${dimensionSegment}} {${gaugeSegment}}`;
}

/**
 * Splits a stored project-description string back into its five editable
 * parts. Returns an object with keys roofStyle, width, length, height,
 * framingGauge.
 *
 * Handles BOTH the new brace-delimited format and legacy records saved
 * before this restructure, which only contain a plain "W' x L' x H'" string
 * with no braces (roof/framing gauge are blank for those).
 *
 * NOTE: returned keys do NOT match the form's field names (roof_style /
 * dimension_width / dimension_length / dimension_height / framing_gauge),
 * so callers must map each value explicitly — never spread the result.
 *
 * Only the edit form needs this — every display location uses
 * formatProjectDescriptionForDisplay() instead.
 */
export function parseProjectDescription(stored) {
  const empty = { roofStyle: "", width: "", length: "", height: "", framingGauge: "" };
  if (!stored) return empty;

  const braceMatches = [...stored.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
  if (braceMatches.length === 3) {
    const [roofSegment, dimensionSegment, gaugeSegment] = braceMatches;
    const dimParts = dimensionSegment.split(" x ").map((p) => p.trim());
    const parseOne = (p) => {
      if (!p || p === "—") return "";
      const n = parseFloat(p.replace("'", ""));
      return Number.isFinite(n) ? String(n) : "";
    };
    return {
      roofStyle: roofSegment === "—" ? "" : roofSegment.toUpperCase(),
      width: parseOne(dimParts[0]),
      length: parseOne(dimParts[1]),
      height: parseOne(dimParts[2]),
      framingGauge: gaugeSegment === "—" ? "" : gaugeSegment.toUpperCase(),
    };
  }

  // Backward compatibility: records saved before this task only ever
  // contain a plain "W' x L' x H'" string with no braces.
  const legacyParts = stored.split(" x ").map((p) => p.trim());
  const parseOne = (p) => {
    if (!p || p === "—") return "";
    const n = parseFloat(p.replace("'", ""));
    return Number.isFinite(n) ? String(n) : "";
  };
  return {
    roofStyle: "",
    width: parseOne(legacyParts[0]),
    length: parseOne(legacyParts[1]),
    height: parseOne(legacyParts[2]),
    framingGauge: "",
  };
}

/**
 * Turns a stored project-description string into a clean, human-readable
 * string for the UI / popup / drawer / print manifest — stripping the curly
 * braces and any "—" placeholders:
 *   "{Vertical Roof} {20' x 30' x 12'} {14 Ga}" -> "Vertical Roof · 20' x 30' x 12' · 14 Ga"
 *
 * Returns null when there is nothing meaningful to show, so callers can omit
 * the line/field entirely (never render a bare "—").
 */
export function formatProjectDescriptionForDisplay(stored) {
  if (!stored) return null;
  const parsed = parseProjectDescription(stored);
  const parts = [];
  if (parsed.roofStyle) parts.push(parsed.roofStyle);
  const dims = [parsed.width, parsed.length, parsed.height].filter((v) => v !== "");
  if (dims.length > 0) {
    const dimStr = [parsed.width || "—", parsed.length || "—", parsed.height || "—"]
      .map((v) => (v ? `${v}'` : "—"))
      .join(" x ");
    parts.push(dimStr);
  }
  if (parsed.framingGauge) parts.push(parsed.framingGauge);
  return parts.length > 0 ? parts.join(" · ") : null;
}
/**
 * Largest single file that can be attached to a project or run. Used by the
 * server actions (core file service check) and by the attachments UI, so
 * both sides always agree. The Supabase bucket's own file size limit must be
 * at least this large.
 */
export const PROJECT_FILE_MAX_BYTES = 30 * 1024 * 1024;

/**
 * MIME types that can be attached to a project or run: PDF only. Used by the
 * server actions (core file service check) and by the attachments UI (file
 * picker filter), so both sides always agree.
 */
export const PROJECT_FILE_TYPES = ["application/pdf"];

/**
 * Repair photos (the Repair form on a project in a repair status): pictures
 * and PDFs. Same size limit as other files (PROJECT_FILE_MAX_BYTES).
 */
export const REPAIR_PHOTO_TYPES = ["image/*", "application/pdf"];

/** Longest "Reported problem" on a repair form, in characters. */
export const REPAIR_PROBLEM_MAX_LENGTH = 4000;

/** Longest project comment, in characters. Checked in the UI and on the server. */
export const PROJECT_COMMENT_MAX_LENGTH = 2000;

/**
 * Project statuses that mark a project as a repair, by system_key (a fixed
 * code in proj_s_project_status that never changes, so the statuses can be
 * renamed). "repairs" is set by staff; the other three are set by the
 * run-status cascade (updateRun) so a repair keeps a repair status while its
 * run is planned / in progress / completed. A repair's amount is never
 * revenue: it is labelled "Repairs", shown in red, and kept out of subtotal sums.
 */
export const REPAIR_STATUS_KEYS = ["repairs", "for_repair", "currently_being_repaired", "repaired"];

// The whole repair flow is shown under this one tab.
const REPAIRS_TAB_STATUS_KEY = "repairs";

/**
 * True when this status has no tab of its own because it is shown under the
 * repairs tab (the repair-flow statuses other than "repairs" itself). Only
 * applies while an active "repairs" status exists to hold them.
 */
export function isGroupedStatusTab(status, statuses = []) {
  const key = status?.system_key;
  if (key === REPAIRS_TAB_STATUS_KEY || !REPAIR_STATUS_KEYS.includes(key)) return false;
  return statuses.some((s) => s.system_key === REPAIRS_TAB_STATUS_KEY && s.is_active !== false);
}

/**
 * Status ids (as strings) that one tab stands for. Every tab stands for its
 * own status only, except the repairs tab, which also covers the grouped
 * repair-flow statuses.
 */
export function getStatusTabGroupIds(statusId, statuses = []) {
  const own = String(statusId);
  const tabStatus = statuses.find((s) => String(s.status_id) === own);
  if (tabStatus?.system_key !== REPAIRS_TAB_STATUS_KEY) return [own];
  const grouped = statuses.filter((s) => s.is_active !== false && isGroupedStatusTab(s, statuses));
  return [own, ...grouped.map((s) => String(s.status_id))];
}

/**
 * True when the project is a repair. The status is resolved from the
 * statuses list first (always current), then from the joined status object
 * (which must include system_key).
 */
export function isRepairProject(project, statuses = []) {
  if (!project) return false;
  const statusKey =
    statuses.find((s) => s.status_id === project.status_id)?.system_key ||
    project.proj_s_project_status?.system_key ||
    "";
  return REPAIR_STATUS_KEYS.includes(statusKey);
}

/**
 * How a project's amount is presented: repairs are red and labelled
 * "Repairs", everything else is green and labelled "Project Subtotal".
 * `prefix` is for compact spots that show the amount without a label cell.
 */
/**
 * True when the project's status has "Finished" ticked in Project Map Setup
 * (proj_s_project_status.is_finished): done or past installation. Finished
 * projects get no age flag, stop the History "Total time" clock and never
 * show in the "not updated" bell. The status is looked up in `statuses` (full
 * status rows, which carry is_finished) first; the project's embedded status
 * is the fallback.
 */
export function isPastInstallProject(project, statuses = []) {
  const status = statuses.find((s) => s.status_id === project?.status_id) || project?.proj_s_project_status;
  return status?.is_finished === true;
}

const DAY_MS = 24 * 60 * 60 * 1000;
// Days without an update before the bell lists a project or run, used when
// Setup → General Settings has no saved value (proj_s_settings).
export const DEFAULT_STALE_AFTER_DAYS = 14;
// Allowed range for that setting.
export const STALE_AFTER_DAYS_LIMITS = { min: 1, max: 365 };
// setting_key values in proj_s_settings (one row per setting).
export const PROJECT_MAP_SETTING_KEYS = { staleAfterDays: "stale_after_days" };

/**
 * Days without an update before the bell lists a project or run: the value
 * saved in Setup → General Settings (`settings` = proj_s_settings rows), else
 * DEFAULT_STALE_AFTER_DAYS when it is missing or out of range.
 */
export function getStaleAfterDays(settings = []) {
  const row = (Array.isArray(settings) ? settings : []).find((s) => s.setting_key === PROJECT_MAP_SETTING_KEYS.staleAfterDays);
  const days = Number(row?.setting_value);
  return Number.isInteger(days) && days >= STALE_AFTER_DAYS_LIMITS.min && days <= STALE_AFTER_DAYS_LIMITS.max
    ? days
    : DEFAULT_STALE_AFTER_DAYS;
}

/**
 * Open projects not updated (updated_at, else created_at) for `staleAfterDays`
 * days or more, oldest first: [{ project, days }].
 */
export function getStaleProjects(projects = [], statuses = [], staleAfterDays = DEFAULT_STALE_AFTER_DAYS, now = new Date()) {
  return projects
    .filter((project) => !isPastInstallProject(project, statuses))
    .map((project) => {
      const touched = new Date(project.updated_at || project.created_at).getTime();
      return Number.isNaN(touched) ? null : { project, days: Math.floor((now.getTime() - touched) / DAY_MS) };
    })
    .filter((item) => item && item.days >= staleAfterDays)
    .sort((a, b) => b.days - a.days || Number(a.project.id) - Number(b.project.id));
}

/**
 * Open runs (status without the "Finished" tick: isFinishedRunStatus) not
 * updated (updated_at, else created_at) for `staleAfterDays` days or more,
 * oldest first: [{ run, days }].
 */
export function getStaleRuns(runs = [], runStatuses = [], staleAfterDays = DEFAULT_STALE_AFTER_DAYS, now = new Date()) {
  const finishedNames = new Set(getFinishedRunStatusNames(runStatuses));
  return runs
    .filter((run) => !finishedNames.has(run.status))
    .map((run) => {
      const touched = new Date(run.updated_at || run.created_at).getTime();
      return Number.isNaN(touched) ? null : { run, days: Math.floor((now.getTime() - touched) / DAY_MS) };
    })
    .filter((item) => item && item.days >= staleAfterDays)
    .sort((a, b) => b.days - a.days || Number(a.run.id) - Number(b.run.id));
}

export function getProjectAmountDisplay(project, statuses = []) {
  const isRepair = isRepairProject(project, statuses);
  return {
    isRepair,
    label: isRepair ? "Repairs" : "Project Subtotal",
    prefix: isRepair ? "Repairs: " : "",
    color: isRepair ? "#dc2626" : "#16a34a",
  };
}

/**
 * Splits a run's stops into revenue and repairs. Repairs are never revenue,
 * so every run total must come from here instead of summing all stops.
 * `runProjects` are proj_t_run_projects rows with a nested proj_t_projects.
 * `revenueCount` / `repairCount` are how many projects make up each amount.
 */
export function splitRunAmounts(runProjects = [], statuses = []) {
  let revenue = 0;
  let repairs = 0;
  let revenueCount = 0;
  let repairCount = 0;
  (runProjects || []).forEach((rp) => {
    const proj = rp?.proj_t_projects;
    if (!proj) return;
    const amount = Number(proj.project_subtotal) || 0;
    if (isRepairProject(proj, statuses)) {
      repairs += amount;
      repairCount += 1;
    } else {
      revenue += amount;
      revenueCount += 1;
    }
  });
  return { revenue, repairs, revenueCount, repairCount };
}

/**
 * Strips "Township" from a place name or address string for display,
 * keeping the city/place name itself intact. Purely a display transform —
 * never mutates the stored value.
 *   "Ashtabula Township" -> "Ashtabula"
 *   "South Bloomfield Township, OH 43011" -> "South Bloomfield, OH 43011"
 */
export function stripTownshipLabel(value) {
  if (!value) return value;
  return String(value).replace(/\s+Township\b/gi, "").replace(/\s{2,}/g, " ").trim();
}

/**
 * Splits a stored paid-sheet state-route string back into an array of
 * state codes for the multi-select form control.
 *
 * Storage format (proj_t_paid_sheet.state_route) is brace-delimited with
 * no separator — same pattern as proj_t_projects.dimension:
 *   "{TX}{OK}{AR}"
 *
 * Examples:
 *   parseStateRoute("{TX}{OK}{AR}") -> ["TX", "OK", "AR"]
 *   parseStateRoute("")             -> []
 *   parseStateRoute("AAA")          -> []  // legacy unbracketed value -> no selection
 */
export function parseStateRoute(value) {
  if (!value) return [];
  const matches = value.match(/\{([^}]*)\}/g) || [];
  return matches.map((m) => m.slice(1, -1)).filter(Boolean);
}

/**
 * Turns an array of selected state codes into the brace-delimited storage
 * string written to proj_t_paid_sheet.state_route.
 *
 *   formatStateRoute(["TX", "OK", "AR"]) -> "{TX}{OK}{AR}"
 *   formatStateRoute([])                 -> ""
 */
export function formatStateRoute(values) {
  if (!Array.isArray(values) || values.length === 0) return "";
  return values.map((v) => `{${v}}`).join("");
}

/**
 * A stop's arrival window (install_start / install_end) for display, shared
 * by the Run detail panel tiles and the Run Calendar pop-up:
 * "Oct 30, 8:00 AM – 5:00 PM" (same day), "Oct 30 – Oct 31", or just
 * "Oct 30". Midnight (set from the run date) shows the date only.
 * Empty string when nothing is set.
 */
export function formatArrivalWindow(start, end) {
  const toDate = (value) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const label = (date, withDay) => {
    const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const isMidnight = date.getHours() === 0 && date.getMinutes() === 0;
    const time = isMidnight ? "" : date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    if (!withDay) return time || day;
    return time ? `${day}, ${time}` : day;
  };
  const from = toDate(start);
  const to = toDate(end);
  if (!from && !to) return "";
  if (!from) return `Until ${label(to, true)}`;
  if (!to || to.getTime() === from.getTime()) return label(from, true);
  const sameDay = from.toDateString() === to.toDateString();
  return `${label(from, true)} – ${label(to, !sameDay)}`;
}
