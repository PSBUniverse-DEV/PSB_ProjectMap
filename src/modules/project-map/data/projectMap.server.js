import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { getCurrentSession } from "@/core/auth/session.service";

// One session lookup per page request, shared by loadPageAccess and
// loadProjectStatusTabAccess (locally a lookup is 3 database trips).
const getSession = cache(getCurrentSession);
import { getFinishedRunStatusNames, getStatusTabGroupIds } from "./projectMap.data";
import projectMapModule from "../index";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase admin configuration");
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// ─── Paged reads ────────────────────────────────────────────

// Supabase returns at most "Max rows" (Settings → API, 1000 by default) per
// request, so lists that can grow past that are read page by page.
// buildQuery must return a NEW query on every call and end with a unique sort
// (e.g. .order("id")), so no row is skipped or repeated between pages.
const PAGE_SIZE = 1000;

export async function fetchAllRows(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

// ─── Setup Loader ───────────────────────────────────────────

export async function loadProjectMapSetup() {
  const supabase = getSupabaseAdmin();

  // Select all project fields including the new operational fields.
  // Uses LEFT JOIN (Supabase default) so projects without lookup records are not excluded.
  // Paged (fetchAllRows): the list can grow past one request's row limit.
  const buildProjectsQuery = () => supabase
    .from("proj_t_projects")
    .select(
      "id, client_name, formatted_address, address_line_1, city, state, state_code, " +
      "postal_code, country, address_latitude, address_longitude, site_latitude, site_longitude, " +
      "location_source, location_confirmed, status_id, dealer, " +
      "building_category_id, permit_status_id, welcome_call_status_id, confirmation_status_id, invoice_number, " +
      "order_received_at, scheduled_project_start, scheduled_project_end, install_start, install_end, " +
      "project_subtotal, project_notes, dimension, missive_link, " +
      "created_at, updated_at, created_by, updated_by, " +
      "proj_s_project_status!proj_t_projects_status_id_fkey(status_id, status_name, status_description, system_key), " +
      // History (written by logProjectStatusChanges in projectMap.actions.js on every status save); the drawer shows it with no extra call.
      "proj_t_project_status_log(log_id, from_status_id, from_status_name, to_status_id, to_status_name, changed_at, duration_seconds, is_baseline, psb_s_user(first_name, last_name, username)), " +
      // Repair form and how many repair photos it has; the drawer's Repair form card shows them with no extra call.
      "proj_t_repair_forms(id, phone_number, form_date, original_installer, reported_problem, updated_at), " +
      "repair_photos:proj_t_files!proj_t_files_repair_project_id_fkey(count)"
    )
    .order("updated_at", { ascending: false })
    .order("id", { ascending: true });

  const queries = {
    projects: fetchAllRows(buildProjectsQuery).then((data) => ({ data, error: null })),
    projectStatuses: supabase
      .from("proj_s_project_status")
      .select("*")
      .order("display_order", { ascending: true })
      .order("status_name", { ascending: true }),
    originAddresses: supabase
      .from("proj_s_origin_addresses")
      .select("*")
      .order("display_order", { ascending: true })
      .order("origin_name", { ascending: true }),
    states: supabase
      .from("proj_s_states")
      .select("*")
      .order("display_order", { ascending: true })
      .order("state_name", { ascending: true }),
    buildingCategories: supabase
      .from("proj_s_building_categories")
      .select("*")
      .order("display_order", { ascending: true })
      .order("building_category_name", { ascending: true }),
    permitStatuses: supabase
      .from("proj_s_permit_status")
      .select("*")
      .order("display_order", { ascending: true })
      .order("status_name", { ascending: true }),
    welcomeCallStatuses: supabase
      .from("proj_s_welcome_call_status")
      .select("*")
      .order("display_order", { ascending: true })
      .order("status_name", { ascending: true }),
    confirmationStatuses: supabase
      .from("proj_s_confirmation_status")
      .select("*")
      .order("display_order", { ascending: true })
      .order("status_name", { ascending: true }),
    runStatuses: supabase
      .from("proj_s_run_status")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    paymentMethods: supabase
      .from("proj_s_payment_method")
      .select("*")
      .order("display_order", { ascending: true })
      .order("method_name", { ascending: true }),
    // Project Map settings (Setup → General Settings), one row per setting_key.
    settings: supabase
      .from("proj_s_settings")
      .select("*"),
  };

  const keys = Object.keys(queries);
  const settled = await Promise.allSettled(Object.values(queries));
  const result = {};
  const errors = [];

  settled.forEach((r, i) => {
    const key = keys[i];
    if (r.status === "fulfilled" && !r.value.error) {
      result[key] = r.value.data || [];
    } else {
      // Log the actual error so we can see why the query failed
      const errMsg = r.status === "rejected"
        ? r.reason?.message || "Promise rejected"
        : r.value?.error?.message || "Unknown error";
      console.error(`[loadProjectMapSetup] Query "${key}" failed:`, errMsg);
      result[key] = [];
      errors.push(key);
    }
  });

  return { ...result, sourceErrors: errors };
}

// Only the lookup tables the Run Calendar uses (no projects list), so the
// calendar does not wait on the heavy projects query of loadProjectMapSetup.
export async function loadRunCalendarSetup() {
  const supabase = getSupabaseAdmin();
  const [projectStatuses, runStatuses, paymentMethods, states] = await Promise.all([
    supabase.from("proj_s_project_status").select("*").order("display_order", { ascending: true }).order("status_name", { ascending: true }),
    supabase.from("proj_s_run_status").select("*").eq("is_active", true).order("display_order", { ascending: true }),
    supabase.from("proj_s_payment_method").select("*").order("display_order", { ascending: true }).order("method_name", { ascending: true }),
    // For the Paid Sheet editor's State field.
    supabase.from("proj_s_states").select("*").eq("is_active", true).order("display_order"),
  ]);
  [["projectStatuses", projectStatuses], ["runStatuses", runStatuses], ["paymentMethods", paymentMethods], ["states", states]].forEach(([key, result]) => {
    if (result.error) console.error(`[loadRunCalendarSetup] Query "${key}" failed:`, result.error.message);
  });
  return {
    projectStatuses: projectStatuses.data || [],
    runStatuses: runStatuses.data || [],
    paymentMethods: paymentMethods.data || [],
    states: states.data || [],
  };
}

// ─── Page Access (card lock) ────────────────────────────────

// Any card route_path as a plain path: "module:key/a/b" → "/a/b", a full URL → its path.
function normalizeRoutePath(value) {
  let text = String(value || "").trim();
  if (!text || text === "#") return "";
  if (text.startsWith("module:")) {
    const rest = text.slice("module:".length);
    const slash = rest.indexOf("/");
    text = slash === -1 ? "/" : rest.slice(slash);
  } else if (/^https?:\/\//i.test(text)) {
    try { text = new URL(text).pathname; } catch { return ""; }
  }
  text = text.split(/[?#]/)[0];
  if (!text.startsWith("/")) text = `/${text}`;
  return text.length > 1 ? text.replace(/\/+$/, "") : text;
}

/**
 * True when the signed-in user has an active role mapped (Card Module Setup)
 * to an active card for this page. Same tables the dashboard uses to show
 * cards. A page with no card is locked for everyone.
 */
export async function loadPageAccess(routePath) {
  const target = normalizeRoutePath(routePath);
  if (!target) return false;
  const session = await getSession();
  if (!session?.userId) return false;

  const supabase = getSupabaseAdmin();
  const [{ data: assignments, error: assignmentError }, { data: cards, error: cardError }] = await Promise.all([
    supabase.from("psb_m_userapproleaccess").select("role_id, is_active").eq("user_id", session.userId),
    supabase.from("psb_s_appcard").select("card_id, route_path, is_active"),
  ]);
  if (assignmentError || cardError) {
    console.error("[loadPageAccess]", assignmentError?.message || cardError?.message);
    return false;
  }

  const cardIds = (cards || [])
    .filter((card) => card.is_active !== false && normalizeRoutePath(card.route_path) === target)
    .map((card) => card.card_id);
  const assignedRoleIds = [...new Set((assignments || []).filter((row) => row.is_active !== false).map((row) => row.role_id))];
  if (cardIds.length === 0 || assignedRoleIds.length === 0) return false;

  const [{ data: roles, error: roleError }, { data: mappings, error: mappingError }] = await Promise.all([
    supabase.from("psb_s_role").select("role_id, is_active").in("role_id", assignedRoleIds),
    supabase.from("psb_m_appcardroleaccess").select("card_id, role_id, is_active").in("card_id", cardIds),
  ]);
  if (roleError || mappingError) {
    console.error("[loadPageAccess]", roleError?.message || mappingError?.message);
    return false;
  }
  const activeRoleIds = new Set((roles || []).filter((role) => role.is_active !== false).map((role) => String(role.role_id)));
  return (mappings || []).some((mapping) => mapping.is_active !== false && activeRoleIds.has(String(mapping.role_id)));
}

// ─── Status Tab Access ──────────────────────────────────────

// app_id of the Project Map application. Found by module_key because ids
// differ between QAS and PROD.
async function loadProjectMapAppId(supabase) {
  const { data: app, error } = await supabase
    .from("psb_s_application")
    .select("app_id")
    .eq("module_key", projectMapModule.module_key)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!app) throw new Error(`No active application with module_key "${projectMapModule.module_key}"`);
  return app.app_id;
}

// The signed-in user's active roles in the Project Map application. A role
// counts only when both the user's assignment and the role itself are active.
async function loadProjectMapRoles(supabase, userId) {
  // The app id and the user's active assignments (all apps) are fetched
  // together, then narrowed to Project Map, which saves a round trip.
  const [appId, { data: assignments, error: assignmentError }] = await Promise.all([
    loadProjectMapAppId(supabase),
    supabase
      .from("psb_m_userapproleaccess")
      .select("role_id, app_id")
      .eq("user_id", userId)
      .eq("is_active", true),
  ]);
  if (assignmentError) throw new Error(assignmentError.message);

  const roleIds = [...new Set((assignments || [])
    .filter((row) => String(row.app_id) === String(appId))
    .map((row) => row.role_id))];
  if (roleIds.length === 0) return [];

  const { data: roles, error: roleError } = await supabase
    .from("psb_s_role")
    .select("role_id, role_name")
    .in("role_id", roleIds)
    .eq("is_active", true)
    .order("role_name", { ascending: true });
  if (roleError) throw new Error(roleError.message);
  return (roles || []).map((role) => ({ roleId: role.role_id, name: role.role_name || "" }));
}

// Switch for environments whose Role Tabs are not set up yet.
// PROJECT_MAP_STATUS_ACCESS_ALL unset or "true": every Project Map user may
// change every status (Role Tabs ticks ignored). "false": the ticks decide.
// Does not affect the role requirement or the page lock.
function isStatusAccessAll() {
  return String(process.env.PROJECT_MAP_STATUS_ACCESS_ALL ?? "true").trim().toLowerCase() !== "false";
}

/**
 * What the signed-in user may see and change in Project Map.
 *
 * Business rule: a user needs at least one active Project Map role
 * (psb_m_userapproleaccess for the app whose module_key is "project-map");
 * without one they cannot open the Project Map at all.
 * Every Project Map user SEES every project and run status:
 * `allowedStatusIds` / `visibleProjectStatusIds` hold every project status id,
 * `allowedRunStatusNames` every run status name.
 * What they may CHANGE comes from the statuses ticked for their roles in
 * Setup → Role Tabs (proj_m_role_project_status / proj_m_role_run_status),
 * all roles combined: `editableProjectStatusIds` (a ticked "Repairs" tab also
 * covers the repair-flow statuses) and `editableRunStatusNames`. Empty lists
 * mean view-only. The write actions in projectMap.actions.js enforce this.
 * While PROJECT_MAP_STATUS_ACCESS_ALL is not "false" (see isStatusAccessAll),
 * the ticks are ignored and every status is editable.
 *
 * `reason` is "ok" when the user may open Project Map; otherwise it says why
 * not, and the page shows it on a blocked screen the user can screenshot for
 * the developers: "no-session" | "no-user" | "no-role" | "error".
 */
export async function loadProjectStatusTabAccess() {
  const access = {
    reason: "ok",
    allowedStatusIds: [],
    visibleProjectStatusIds: [],
    allowedRunStatusNames: [],
    finishedRunStatusNames: [],
    editableProjectStatusIds: [],
    editableRunStatusNames: [],
    readOnly: false,
    canCommentAndAttach: false,
    user: null,
    roles: [],
  };

  try {
    const session = await getSession();
    if (!session?.userId) return { ...access, reason: "no-session" };

    const supabase = getSupabaseAdmin();
    // Lookups that don't depend on each other run together; only the tick
    // mappings below wait for the roles. Each round trip counts on page load.
    const [userResult, roles, statusesResult, runStatusesResult] = await Promise.all([
      supabase
        .from("psb_s_user")
        .select("user_id, username, email, first_name, last_name")
        .eq("user_id", session.userId)
        .maybeSingle(),
      loadProjectMapRoles(supabase, session.userId),
      supabase.from("proj_s_project_status").select("status_id, status_name, is_active, system_key"),
      supabase.from("proj_s_run_status").select("status_id, status_name, system_key, is_finished"),
    ]);
    if (userResult.error) throw new Error(userResult.error.message);
    const user = userResult.data;
    if (!user) return { ...access, reason: "no-user", user: { userId: session.userId, name: "", username: "", email: session.email || "" } };

    access.user = {
      userId: user.user_id,
      name: `${user.first_name || ""} ${user.last_name || ""}`.trim(),
      username: user.username || "",
      email: user.email || "",
    };
    access.roles = roles;
    if (access.roles.length === 0) return { ...access, reason: "no-role" };
    if (statusesResult.error) throw new Error(statusesResult.error.message);
    if (runStatusesResult.error) throw new Error(runStatusesResult.error.message);
    const roleIds = access.roles.map((role) => role.roleId);

    const [mappingResult, runMappingResult, optionsResult] = await Promise.all([
      supabase.from("proj_m_role_project_status").select("status_id").in("role_id", roleIds),
      supabase.from("proj_m_role_run_status").select("status_id").in("role_id", roleIds),
      supabase.from("proj_m_role_options").select("role_id, can_comment_and_attach").in("role_id", roleIds),
    ]);
    if (mappingResult.error) throw new Error(mappingResult.error.message);

    // Seeing: every Project Map user sees every project and run status.
    const statuses = statusesResult.data || [];
    const runStatuses = runStatusesResult.data || [];
    access.allowedStatusIds = statuses.map((status) => String(status.status_id));
    access.visibleProjectStatusIds = access.allowedStatusIds;
    access.allowedRunStatusNames = runStatuses.map((status) => status.status_name);
    // Run statuses that end a run ("Finished" ticked in Setup); every other one is "open".
    access.finishedRunStatusNames = getFinishedRunStatusNames(runStatuses);

    // Changing: only the statuses ticked for one of the user's roles. Several
    // roles can tick the same status, so de-duplicate.
    const tickedIds = [...new Set((mappingResult.data || []).map((row) => String(row.status_id)))];
    access.editableProjectStatusIds = [
      ...new Set(tickedIds.flatMap((statusId) => getStatusTabGroupIds(statusId, statuses))),
    ];
    // Runs store their status as the name, so run ticks are turned into names.
    // A failed run-tick lookup leaves runs view-only instead of blocking the page.
    if (runMappingResult.error) {
      console.error("[loadProjectStatusTabAccess] run ticks:", runMappingResult.error.message);
      access.editableRunStatusNames = [];
    } else {
      const tickedRunIds = new Set((runMappingResult.data || []).map((row) => String(row.status_id)));
      access.editableRunStatusNames = runStatuses
        .filter((status) => tickedRunIds.has(String(status.status_id)))
        .map((status) => status.status_name);
    }

    if (isStatusAccessAll()) {
      access.editableProjectStatusIds = access.allowedStatusIds;
      access.editableRunStatusNames = access.allowedRunStatusNames;
    }

    // Read only: the user's roles tick nothing in Role Tabs (e.g. a "Viewer"
    // role with no ticks). They may open every page their cards allow, but
    // edit nothing and change no Setup. Comments and files follow
    // canCommentAndAttach below instead.
    access.readOnly = access.editableProjectStatusIds.length === 0 && access.editableRunStatusNames.length === 0;

    // Comments & files (Role Tabs → "Comments & Files"): a role may comment and
    // attach on every project and run unless its proj_m_role_options row says
    // no (e.g. Viewer); no row = yes. Several roles combine: one "yes" is enough.
    // While the env switch lets everyone change everything, everyone may.
    // If the lookup fails, fall back to the edit ticks.
    if (isStatusAccessAll()) {
      access.canCommentAndAttach = true;
    } else if (optionsResult.error) {
      console.error("[loadProjectStatusTabAccess] role options:", optionsResult.error.message);
      access.canCommentAndAttach = !access.readOnly;
    } else {
      const blockedRoleIds = new Set(
        (optionsResult.data || []).filter((row) => row.can_comment_and_attach === false).map((row) => String(row.role_id))
      );
      access.canCommentAndAttach = roleIds.some((roleId) => !blockedRoleIds.has(String(roleId)));
    }

    return access;
  } catch (error) {
    console.error("[loadProjectStatusTabAccess]", error?.message);
    return { ...access, reason: "error", allowedStatusIds: [] };
  }
}

/**
 * Data for the "Role Tabs" setup screen: every Project Map role (psb_s_role
 * rows of the app whose module_key is "project-map", switched on or off), and
 * every role ↔ status row in the project and run mapping tables.
 */
export async function loadRoleStatusMappings() {
  const supabase = getSupabaseAdmin();
  let appId;
  try {
    appId = await loadProjectMapAppId(supabase);
  } catch (error) {
    console.error("[loadRoleStatusMappings] application:", error?.message);
    return { roles: [], mappings: [], runMappings: [], options: [] };
  }

  const [rolesResult, mappingsResult, runMappingsResult, optionsResult] = await Promise.all([
    supabase.from("psb_s_role").select("role_id, role_name, is_active").eq("app_id", appId).order("role_name", { ascending: true }),
    supabase.from("proj_m_role_project_status").select("role_id, status_id"),
    supabase.from("proj_m_role_run_status").select("role_id, status_id"),
    supabase.from("proj_m_role_options").select("role_id, can_comment_and_attach"),
  ]);

  if (rolesResult.error) console.error("[loadRoleStatusMappings] roles:", rolesResult.error.message);
  if (mappingsResult.error) console.error("[loadRoleStatusMappings] mappings:", mappingsResult.error.message);
  if (runMappingsResult.error) console.error("[loadRoleStatusMappings] run mappings:", runMappingsResult.error.message);
  if (optionsResult.error) console.error("[loadRoleStatusMappings] role options:", optionsResult.error.message);

  return {
    roles: rolesResult.data || [],
    mappings: mappingsResult.data || [],
    runMappings: runMappingsResult.data || [],
    options: optionsResult.data || [],
  };
}

/**
 * Every run status, switched on or off, for the setup grid.
 * loadProjectMapSetup returns active ones only, which the map pages need.
 */
/**
 * Setup → Status Cascade rules (proj_m_run_status_cascade), one per run
 * status: [{ run_status_id, project_status_id, repair_project_status_id }].
 * A failed read returns [] (the page then shows every row as "No change").
 */
export async function loadRunStatusCascade() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("proj_m_run_status_cascade")
    .select("run_status_id, project_status_id, repair_project_status_id, updated_at");
  if (error) {
    console.error("[loadRunStatusCascade]", error.message);
    return [];
  }
  return data || [];
}

export async function loadAllRunStatuses() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("proj_s_run_status")
    .select("*")
    .order("display_order", { ascending: true });
  if (error) {
    console.error("[loadAllRunStatuses]", error.message);
    return [];
  }
  return data || [];
}

// ─── Analytics Loader ───────────────────────────────────────

/**
 * Everything the Analytics reports read, and nothing more: projects with their
 * status history, runs in the run statuses this user may see (with a stop
 * count), and the lookup lists. Used by the Analytics page and its server
 * actions; only the worked-out reports are sent to the browser.
 */
export async function loadAnalyticsData(access) {
  const supabase = getSupabaseAdmin();
  const runStatusNames = access?.allowedRunStatusNames || [];
  const rows = async (query) => {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  };

  const [projects, runs, statuses, runStatuses, buildingCategories, permitStatuses, welcomeCallStatuses, confirmationStatuses, settings] = await Promise.all([
    fetchAllRows(() => supabase
      .from("proj_t_projects")
      .select(
        "id, client_name, status_id, state, building_category_id, dealer, project_subtotal, order_received_at, created_at, updated_at, " +
        "welcome_call_status_id, confirmation_status_id, permit_status_id, install_start, " +
        "proj_t_project_status_log(from_status_id, to_status_id, changed_at, duration_seconds, is_baseline)"
      )
      .order("id", { ascending: true })),
    runStatusNames.length === 0
      ? Promise.resolve([])
      : fetchAllRows(() => supabase
        .from("proj_t_runs")
        .select(
          "id, run_date, original_run_date, status, estimated_subtotal, estimated_mileage, estimated_duration, team_assigned, " +
          "run_code, run_number, run_name, stops:proj_t_run_projects(count)"
        )
        .in("status", runStatusNames)
        .order("id", { ascending: true })),
    rows(supabase.from("proj_s_project_status").select("*").order("display_order", { ascending: true }).order("status_name", { ascending: true })),
    rows(supabase.from("proj_s_run_status").select("*").eq("is_active", true).order("display_order", { ascending: true })),
    rows(supabase.from("proj_s_building_categories").select("*").order("display_order", { ascending: true }).order("building_category_name", { ascending: true })),
    rows(supabase.from("proj_s_permit_status").select("*").order("display_order", { ascending: true }).order("status_name", { ascending: true })),
    rows(supabase.from("proj_s_welcome_call_status").select("*").order("display_order", { ascending: true }).order("status_name", { ascending: true })),
    rows(supabase.from("proj_s_confirmation_status").select("*").order("display_order", { ascending: true }).order("status_name", { ascending: true })),
    rows(supabase.from("proj_s_settings").select("*")),
  ]);

  return {
    // When this data was read, shown on the page as "numbers as of …".
    loadedAt: new Date().toISOString(),
    projects,
    // The stop count arrives as [{ count }]; the reports read run.stops as a number.
    runs: runs.map((run) => ({ ...run, stops: Number(run.stops?.[0]?.count) || 0 })),
    statuses,
    runStatuses,
    buildingCategories,
    permitStatuses,
    welcomeCallStatuses,
    confirmationStatuses,
    settings,
  };
}

// A short-lived copy of the Analytics data, kept in this server's memory, so
// changing filters or clicking bars right after does not reload everything.
// fresh: true (page open, Refresh) always reads the database again.
const ANALYTICS_DATA_KEEP_MS = 60 * 1000;
let analyticsDataCopy = null; // { key, at, promise }

export async function loadAnalyticsDataCached(access, { fresh = false } = {}) {
  const key = (access?.allowedRunStatusNames || []).join("|");
  const now = Date.now();
  if (!fresh && analyticsDataCopy && analyticsDataCopy.key === key && now - analyticsDataCopy.at < ANALYTICS_DATA_KEEP_MS) {
    return analyticsDataCopy.promise;
  }
  const promise = loadAnalyticsData(access);
  analyticsDataCopy = { key, at: now, promise };
  try {
    return await promise;
  } catch (err) {
    // A failed read is not kept.
    if (analyticsDataCopy?.promise === promise) analyticsDataCopy = null;
    throw err;
  }
}

// ─── Analytics Pins ─────────────────────────────────────────

/**
 * The signed-in user's pinned Analytics reports, in order ([] = none).
 * null when they could not be read: the page then turns pinning off, so a
 * save can never replace pins it did not see. Never stops the page.
 */
export async function loadAnalyticsPins(access) {
  const { data, error } = await getSupabaseAdmin()
    .from("proj_t_analytics_pins")
    .select("report_keys")
    .eq("user_id", access.user.userId)
    .maybeSingle();
  if (error) {
    console.error("[loadAnalyticsPins]", error.message);
    return null;
  }
  return data?.report_keys || [];
}

/** Saves the signed-in user's pinned Analytics reports (one row per user). */
export async function storeAnalyticsPins(access, reportKeys) {
  const { error } = await getSupabaseAdmin()
    .from("proj_t_analytics_pins")
    .upsert(
      { user_id: access.user.userId, report_keys: reportKeys, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
  if (error) throw new Error(error.message);
}

// ─── Runs Loader ────────────────────────────────────────────

// Which runs loadRuns returns (second argument, all optional):
// - statusScope: "open" = run statuses that do not end a run, "finished" =
//   those that do (access.finishedRunStatusNames), "all" (default) = both.
// - runDateFrom (included) / runDateBefore (excluded): "YYYY-MM-DD" limits on
//   run_date. Runs without a run date are left out when either is set.
const RUN_STATUS_SCOPES = ["all", "open", "finished"];
const isDateKey = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

export async function loadRuns(access, { statusScope = "all", runDateFrom = null, runDateBefore = null } = {}) {
  // Only runs in statuses this user's Project Map roles may see. A page that has
  // already looked access up passes it in to save a second lookup.
  const runAccess = access || (await loadProjectStatusTabAccess());
  const scope = RUN_STATUS_SCOPES.includes(statusScope) ? statusScope : "all";
  const finishedNames = new Set(runAccess.finishedRunStatusNames || []);
  const statusNames = (runAccess.allowedRunStatusNames || []).filter((name) =>
    scope === "all" || (scope === "finished") === finishedNames.has(name));
  if (statusNames.length === 0) return [];

  const supabase = getSupabaseAdmin();

  // Runs and each run's Paid Sheet header (proj_t_paid_sheet, one row per run)
  // load together, page by page (fetchAllRows). Paid sheets are read whole
  // instead of by run id: a list of 1000+ ids makes the request address too
  // long. A run with no saved Paid Sheet row has no entry here, so
  // dot_number/state_route stay null until the sheet is saved.
  const [runs, paidSheets] = await Promise.all([
    fetchAllRows(() => {
      let query = supabase
        .from("proj_t_runs")
        // proj_t_run_status_log: the run's History (written by logRunStatusChange in projectMap.actions.js).
        .select("*, proj_s_origin_addresses(*), proj_t_run_projects(id, proj_t_projects(client_name, city, payment_method_type, project_subtotal, proj_s_project_status!proj_t_projects_status_id_fkey(status_name, system_key))), proj_t_run_status_log(log_id, from_status, to_status, changed_at, duration_seconds, is_baseline, psb_s_user(first_name, last_name, username))")
        .in("status", statusNames);
      if (isDateKey(runDateFrom)) query = query.gte("run_date", runDateFrom);
      if (isDateKey(runDateBefore)) query = query.lt("run_date", runDateBefore);
      return query
        .order("run_date", { ascending: false })
        .order("id", { ascending: true });
    }),
    fetchAllRows(() => supabase
      .from("proj_t_paid_sheet")
      .select("run_id, dot_number, state_route")
      .order("run_id", { ascending: true })),
  ]);
  const paidSheetByRunId = Object.fromEntries(paidSheets.map((ps) => [ps.run_id, ps]));

  return runs.map((run) => {
    const ps = paidSheetByRunId[run.id];
    return {
      ...run,
      dot_number: ps?.dot_number ?? null,
      state_route: ps?.state_route ?? null,
    };
  });
}

export async function loadRunDetails(runId) {
  const supabase = getSupabaseAdmin();

  const [runResult, projectsResult] = await Promise.all([
    supabase.from("proj_t_runs").select("*, proj_s_origin_addresses(*)").eq("id", runId).single(),
    supabase
      .from("proj_t_run_projects")
      .select("*, proj_t_projects(id, client_name, formatted_address, address_line_1, city, state, state_code, postal_code, country, address_latitude, address_longitude, site_latitude, site_longitude, dealer, building_category_id, permit_status_id, welcome_call_status_id, confirmation_status_id, invoice_number, project_subtotal, order_received_at, scheduled_project_start, scheduled_project_end, install_start, install_end, project_notes, dimension, missive_link, payment_method_type, payment_method_number, paid_sheet_notes, paid_sheet_done, status_before_run_completion_id, proj_s_project_status!proj_t_projects_status_id_fkey(*), previous_project_status:proj_s_project_status!proj_t_projects_status_before_run_completion_id_fkey(*), proj_s_building_categories(*), proj_s_permit_status(*), proj_s_welcome_call_status(*), proj_s_confirmation_status(*), proj_s_payment_method(id, method_name, method_description))")
      .eq("run_id", runId)
      .order("stop_sequence"),
  ]);

  if (runResult.error) throw new Error(runResult.error.message);
  if (projectsResult.error) throw new Error(projectsResult.error.message);

  return {
    run: runResult.data || null,
    projects: projectsResult.data || [],
  };
}
