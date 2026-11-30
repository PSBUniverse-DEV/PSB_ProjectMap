"use server";

/**
 * Analytics server actions. The reports and the click-through lists are
 * worked out here and only the results go to the browser (a few KB), so the
 * page stays fast however many projects there are. The loaded data is kept
 * for 60 seconds (loadAnalyticsDataCached), so filter changes and clicks
 * right after are quick; Refresh asks for fresh data.
 * Same access as the page: a Project Map role and the Analytics page card.
 */
import { loadAnalyticsDataCached, loadPageAccess, loadProjectStatusTabAccess, storeAnalyticsPins } from "./projectMap.server";
import { PROJECT_MAP_PAGES } from "./projectMap.data";
import { buildAnalyticsList, buildAnalyticsReports, normalizeAnalyticsPins } from "./projectMap.analytics";

async function requireAnalyticsAccess() {
  const access = await loadProjectStatusTabAccess();
  if (access.reason === "no-session") throw new Error("Your sign-in has expired. Please sign in again.");
  if (access.reason !== "ok") throw new Error("You do not have access to Project Map.");
  if (!(await loadPageAccess(PROJECT_MAP_PAGES.analytics))) throw new Error("You do not have access to the Analytics page.");
  return access;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Every Analytics report for these filters: { rangeKey, from, to, state, categoryId }
 * (from / to are used for the "custom" period only).
 * options.fresh: read the database again instead of the 60-second copy.
 */
export async function loadAnalyticsReports(filters = {}, options = {}) {
  const access = await requireAnalyticsAccess();
  const data = await loadAnalyticsDataCached(access, { fresh: options?.fresh === true });
  return buildAnalyticsReports(data, filters, todayKey());
}

/**
 * Saves the pinned reports, in order, and returns what was saved. Always for
 * the signed-in user: the browser never says whose pins they are.
 */
export async function saveAnalyticsPins(reportKeys = []) {
  const access = await requireAnalyticsAccess();
  const pins = normalizeAnalyticsPins(reportKeys);
  await storeAnalyticsPins(access, pins);
  return pins;
}

/** The projects or runs behind one clicked bar, cell or table row. */
export async function loadAnalyticsList(click = {}, filters = {}) {
  const access = await requireAnalyticsAccess();
  const data = await loadAnalyticsDataCached(access);
  return buildAnalyticsList(data, click, filters, todayKey());
}