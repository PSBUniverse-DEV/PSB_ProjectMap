"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button, Modal, toastError, toastSuccess } from "@/shared/components/ui";
import { startNavbarLoader } from "@/shared/utils/navbar-loader";
import { deleteProject, calculateRoute, calculateMultiStopRoute, deleteRun, removeProjectFromRun, loadRunDetails, reorderRunStops, recalculateRunRoute, addProjectToRun, updateRun, updateProject, getProjectRunAssignment, updateStopNote, updateRunStopsCount, loadProjects, loadRuns, loadAllRunProjects, loadProjectMapSync } from "../data/projectMap.actions";
import { computeRunSegmentData } from "../utils/runSegments";
import { reverseGeocode } from "../utils/geocoding";
import { useProjectMapRealtime } from "../hooks/useProjectMapRealtime";
import { useProjectMapPolling } from "../hooks/useProjectMapPolling";
import ProjectMap from "../components/ProjectMap";
import ProjectList from "../components/ProjectList";
import ProjectDetailDrawer from "../components/ProjectDetailDrawer";
import RunList from "../components/RunList";
import RunDetailPanel from "../components/RunDetailPanel";
import RunForm from "../components/RunForm";
import ConfirmDeleteByName from "../components/ConfirmDeleteByName";
import StopStatusPrompt from "../components/StopStatusPrompt";
import FilterBar from "../components/FilterBar";
import AddProjectForm from "../components/AddProjectForm";
import MapSearch from "../components/MapSearch";
import { splitRunAmounts, getStatusTabGroupIds, runStatusNameByKey, canEditProjectStatusId, canEditRunStatusName, canCommentAndAttach, isOwnFile, formatDisplayDate, getStaleProjects, getStaleRuns, getStaleAfterDays, PROJECT_MAP_PAGES } from "../data/projectMap.data";
import FilterChips from "../components/FilterChips";
import RunFilterPanel from "../components/RunFilterPanel";
import RunFilterChips from "../components/RunFilterChips";
import RunStatusTabs from "../components/RunStatusTabs";
import ProjectStatusTabs from "../components/ProjectStatusTabs";
import StaleProjectsBell from "../components/StaleProjectsBell";
// Stable empty filter object handed to ProjectMap while on the Runs tab.
// ProjectMap applies whatever filters object it receives to its pins; on the
// Runs tab the run status tabs must govern the map instead, so the project
// filters are replaced with this empty object. Defined at module level so its
// identity never changes between renders (keeps ProjectMap's memoized pin
// filtering from re-running needlessly).
const EMPTY_PROJECT_FILTERS = Object.freeze({});

/**
 * buildRouteFingerprint — a cheap string signature of everything that can
 * change a run's driving route: the run's origin coordinates plus the stop
 * coordinates in stop order. Used by the route cache (see the route
 * calculation effect) to decide whether a stored OSRM result can be reused.
 *
 * The route depends ONLY on these inputs — edits to stop dates, invoices,
 * notes, or prices never change the fingerprint, so they safely reuse the
 * cached route. Adding, removing, or REORDERING stops (or moving the origin)
 * changes it, which forces a recalculation — so no manual cache
 * invalidation is ever needed. Coordinates are rounded to 6 decimal places
 * (~0.1 m) to match how the OSRM action sanitizes them.
 */
function buildRouteFingerprint(run, runProjects) {
  const parts = [String(run?.id ?? "no-run")];
  const origin = run?.proj_s_origin_addresses;
  if (origin && origin.latitude != null && origin.longitude != null) {
    parts.push(`${Number(origin.latitude).toFixed(6)},${Number(origin.longitude).toFixed(6)}`);
  } else {
    parts.push("no-origin");
  }
  (runProjects || []).forEach((rp) => {
    const proj = rp.proj_t_projects || {};
    const lat = Number(proj.site_latitude ?? proj.address_latitude);
    const lng = Number(proj.site_longitude ?? proj.address_longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      parts.push(`${lat.toFixed(6)},${lng.toFixed(6)}`);
    }
  });
  return parts.join("|");
}

/**
 * storeRouteCache — saves a computed route in the session cache and keeps the
 * cache bounded. Route geometry payloads are sizable, so entries beyond the
 * ~25 most recently cached runs are evicted (Map preserves insertion order,
 * so the first key is the oldest).
 */
function storeRouteCache(map, runId, entry) {
  map.set(runId, entry);
  if (map.size > 25) {
    map.delete(map.keys().next().value);
  }
}


export default function ProjectMapView({ projects: initialProjects = [], statuses = [], origins = [], states = [], runs: initialRuns = [], buildingCategories = [], permitStatuses = [], welcomeCallStatuses = [], confirmationStatuses = [], runStatuses = [], statusTabAccess = null, pageAccess = null, settings = [] }) {
  const router = useRouter();
  const [mode, setMode] = useState("projects");
  const [showLabels, setShowLabels] = useState(true);
  const [filters, setFilters] = useState({});
  const isInitializedRef = useRef(false);
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [initialLocation, setInitialLocation] = useState(null);
  const [tempMarker, setTempMarker] = useState(null);
  const [searchMarker, setSearchMarker] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [mapSearchResults, setMapSearchResults] = useState([]);
  const [searchResults, setSearchResults] = useState(null); // For filter search (project list)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selectedOriginId, setSelectedOriginId] = useState(null);
  const [routeData, setRouteData] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const prevSearchRef = useRef("");
  const [loadedProjects, setProjects] = useState(initialProjects);
  // `projects` is the Projects tab's list: only statuses this user's roles may
  // see, so a project moved to another status drops out at once. The Runs tab
  // reads `loadedProjects` instead (project statuses do not apply there).
  // A missing prop means no restriction.
  const projects = useMemo(() => {
    const visibleIds = statusTabAccess?.visibleProjectStatusIds;
    if (!visibleIds) return loadedProjects;
    // Projects with no status are shown to everyone so they can be given one.
    return loadedProjects.filter((project) => project.status_id == null || visibleIds.includes(String(project.status_id)));
  }, [loadedProjects, statusTabAccess]);

  useEffect(() => {
    setProjects(initialProjects);
  }, [initialProjects]);

  // Runs state — local copy so we can update it after mutations
  const [loadedRuns, setRuns] = useState(initialRuns);
  // A run moved to a status this user's roles cannot see drops out at once,
  // without waiting for the next sync. A missing prop means no restriction.
  const runs = useMemo(() => {
    const names = statusTabAccess?.allowedRunStatusNames;
    if (!names) return loadedRuns;
    return loadedRuns.filter((run) => names.includes(run.status));
  }, [loadedRuns, statusTabAccess]);
  useEffect(() => { 
    console.log("[DEBUG] initialRuns changed:", initialRuns); 
    setRuns(initialRuns); 
  }, [initialRuns]);

  const [selectedRunId, setSelectedRunId] = useState(null);
  const [showRunForm, setShowRunForm] = useState(false);
  const [editingRun, setEditingRun] = useState(null);
  const [confirmDeleteRunId, setConfirmDeleteRunId] = useState(null);
  // "Add to Run" question: { projectId, clientName, runDate } while open.
  const [confirmAddProject, setConfirmAddProject] = useState(null);
  // "Choose a status" pop-up after stops leave a run (stop removed, run cancelled
  // or deleted): { title, message, stops: [{ projectId, clientName, statusId }] }.
  const [stopPrompt, setStopPrompt] = useState(null);
  const [runProjects, setRunProjects] = useState([]);
  const [runRouteData, setRunRouteData] = useState(null);
  const [runRouteLoading, setRunRouteLoading] = useState(false);

  const [runSegmentData, setRunSegmentData] = useState(null);
  // Runs whose stops were reordered by hand since their last Recalculate Run:
  // their route line, distance and time still belong to the old order.
  const [staleRouteRunIds, setStaleRouteRunIds] = useState(() => new Set());
  const [showRouteErrorModal, setShowRouteErrorModal] = useState(false);
  // Status tabs are shown per Project Map role. Users with none never reach this
  // view (ProjectMapPage shows a blocked screen). A missing prop means no restriction.
  const visibleTabStatusIds = statusTabAccess ? statusTabAccess.allowedStatusIds : null;
  // Run statuses work the same way: null = no restriction, empty = no runs at all.
  const allowedRunStatusNames = statusTabAccess ? statusTabAccess.allowedRunStatusNames : null;
  const canSeeRuns = !allowedRunStatusNames || allowedRunStatusNames.length > 0;
  const visibleRunStatuses = useMemo(
    () => (allowedRunStatusNames ? runStatuses.filter((status) => allowedRunStatusNames.includes(status.status_name)) : runStatuses),
    [runStatuses, allowedRunStatusNames]
  );
  const [recalculating, setRecalculating] = useState(false);
  const [editingStopNote, setEditingStopNote] = useState(null);
  const [editingStopDate, setEditingStopDate] = useState(null);
  const [editingStopInvoice, setEditingStopInvoice] = useState(null);
  const [editingStopConfirmation, setEditingStopConfirmation] = useState(null);
  const [editingProjectPrice, setEditingProjectPrice] = useState(null);
  const [priceValue, setPriceValue] = useState("");
  const [allRunProjects, setAllRunProjects] = useState([]);
  // Opens on the "scheduled" run status (found by system_key, whatever it is
  // named) when this user's roles may see it; otherwise on "All".
  const [runFilters, setRunFilters] = useState(() => {
    const scheduledName = runStatusNameByKey(runStatuses, "scheduled");
    return {
      status: scheduledName && (!allowedRunStatusNames || allowedRunStatusNames.includes(scheduledName)) ? [scheduledName] : [],
    };
  });
  const [runSearch, setRunSearch] = useState("");

  const activeProjectStatusIds = useMemo(
    () => new Set(statuses.filter((status) => status?.is_active !== false).map((status) => String(status.status_id))),
    [statuses]
  );
  const activeRunStatusNames = useMemo(
    () => new Set(visibleRunStatuses.filter((status) => status?.is_active !== false).map((status) => status.status_name).filter(Boolean)),
    [visibleRunStatuses]
  );

  // Keep selected tab filters synchronized with setup activation changes. A
  // deactivated status should disappear from the track and stop filtering
  // records, while activating a status should make it available immediately.
  useEffect(() => {
    setFilters((previous) => {
      const selected = Array.isArray(previous.status)
        ? previous.status.map(String)
        : previous.status
          ? [String(previous.status)]
          : [];
      const next = selected.filter((statusId) => activeProjectStatusIds.has(statusId));
      if (next.length === selected.length && next.every((value, index) => value === selected[index])) return previous;
      return { ...previous, status: next };
    });
  }, [activeProjectStatusIds]);

  useEffect(() => {
    setRunFilters((previous) => {
      const selected = Array.isArray(previous.status) ? previous.status : [];
      const next = selected.filter((statusName) => activeRunStatusNames.has(statusName));
      if (next.length === selected.length && next.every((value, index) => value === selected[index])) return previous;
      return { ...previous, status: next };
    });
  }, [activeRunStatusNames]);
  const [isLoadingRunDetails, setIsLoadingRunDetails] = useState(false);
  const [runReloadKey, setRunReloadKey] = useState(0);
  const runRequestIdRef = useRef(0);
  // Latest selected run id for async callbacks (refreshRunData) — avoids
  // stale closures when a sync fires long after the callback was created.
  const selectedRunIdRef = useRef(null);
  // Drag-and-drop stop order: the order waiting to be saved, the save running
  // now, and a counter bumped on every drop. Live sync checks these so it never
  // puts an older order back on screen while a save is pending.
  const pendingStopOrderRef = useRef(null);
  const stopOrderSaveRef = useRef(null);
  const stopOrderVersionRef = useRef(0);
  const runProjectsRef = useRef([]);
  const runSelectionInProgressRef = useRef(false);
  // Session cache of computed run routes (see buildRouteFingerprint /
  // storeRouteCache). Keyed by run id → { fingerprint, routeData, segmentData }.
  // Deliberately survives closing/reopening the Run Detail Panel, so
  // re-selecting a recently viewed run redraws its route instantly instead
  // of waiting on the slow public OSRM server again.
  const runRouteCacheRef = useRef(new Map());

  // Keep selectedRunIdRef in sync (in an effect, not during render).
  useEffect(() => {
    selectedRunIdRef.current = selectedRunId;
  }, [selectedRunId]);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  // The default project tab: the status with system_key "new_dealer_order", whatever it is named.
  const defaultStatusId = useMemo(() => {
    const status = statuses.find((s) => s.system_key === "new_dealer_order" && s.is_active !== false);
    const id = status ? String(status.status_id) : "";
    // Only when this user's roles give that tab; otherwise the page opens on "All".
    return id && (visibleTabStatusIds === null || visibleTabStatusIds.includes(id)) ? id : "";
  }, [statuses, visibleTabStatusIds]);

  // Set default status on initial mount
  useEffect(() => {
    if (defaultStatusId && !isInitializedRef.current) {
      setFilters({ status: defaultStatusId });
      isInitializedRef.current = true;
    }
  }, [defaultStatusId]);

  // Fetch all run projects for the Assigned Run lookup
  useEffect(() => {
    let cancelled = false;
    loadAllRunProjects()
      .then((data) => { if (!cancelled) setAllRunProjects(data); })
      .catch((err) => { if (!cancelled) console.error("[ProjectMapView] Failed to load run projects:", err); });
    return () => { cancelled = true; };
  }, []);

  // Single source of truth: projectId -> { run, runProjectId, stopSequence }.
  // runProjectId is the proj_t_run_projects row id — the key that
  // removeProjectFromRun / updateStopSequence expect, so unassign flows can
  // resolve it from the project alone.
  const projectRunLookup = useMemo(() => {
    // Runs by id, so each stop finds its run at once instead of searching the list.
    const runsById = new Map(runs.map((r) => [r.id, r]));
    const lookup = new Map();
    allRunProjects.forEach((rp) => {
      const run = runsById.get(rp.run_id);
      if (run) {
        lookup.set(rp.project_id, {
          run,
          runProjectId: rp.id,
          stopSequence: rp.stop_sequence,
        });
      }
    });
    return lookup;
  }, [allRunProjects, runs]);

  const refreshRuns = useCallback(async () => {
    try {
      const freshRuns = await loadRuns();
      setRuns(freshRuns);
    } catch (err) {
      console.error("[ProjectMapView] Failed to refresh runs:", err);
    }
  }, []);

  const refreshRunProjects = useCallback(async () => {
    try {
      const freshRunProjects = await loadAllRunProjects();
      setAllRunProjects(freshRunProjects);
    } catch (err) {
      console.error("[ProjectMapView] Failed to refresh run projects:", err);
    }
  }, []);

  const clearRunState = useCallback(() => {
    setSelectedRunId(null);
    setRunProjects([]);
    setRunRouteData(null);
    setRunSegmentData(null);
    setRunRouteLoading(false);
    setConfirmDeleteRunId(null);
    setEditingStopNote(null);
  }, []);

  const handleRemoveFilter = useCallback((filterKey, value) => {
    // Called with a specific value: remove just that value from a multi-select
    // filter array (permitStatus, welcomeCallStatus, confirmationStatus, dealer, state), leaving
    // any other selected values in place.
    if (value !== undefined) {
      setFilters((prev) => ({
        ...prev,
        [filterKey]: (prev[filterKey] || []).filter((v) => v !== value),
      }));
      return;
    }

    const filterResets = {
      status: [],
      permitStatus: [],
      welcomeCallStatus: [],
      confirmationStatus: [],
      dealer: [],
      state: [],
      orderReceived: { orderReceivedFrom: "", orderReceivedTo: "" },
      scheduled: { scheduledFrom: "", scheduledTo: "" },
      install: { installFrom: "", installTo: "" },
    };

    const reset = filterResets[filterKey];
    if (reset && typeof reset === "object" && !Array.isArray(reset)) {
      setFilters({ ...filters, ...reset });
    } else {
      setFilters({ ...filters, [filterKey]: reset });
    }
  }, [filters]);

  // Toggles a project status in the status-tabs multi-select filter. Clicking
  // an already-selected tab deselects it; clicking "All" (empty statusId)
  // clears every selection. `filters.status` is now an array of status id
  // strings, OR'd together in filteredProjects/ProjectList/ProjectMap.
  const handleProjectStatusSelect = useCallback((statusId) => {
    setFilters((prev) => {
      if (!statusId) {
        return { ...prev, status: [] };
      }
      // The "Repairs" tab stands for the whole repair flow, so toggle every
      // status id in the tab's group together. Other tabs are a group of one.
      const groupIds = getStatusTabGroupIds(statusId, statuses);
      const current = Array.isArray(prev.status) ? prev.status : (prev.status ? [String(prev.status)] : []);
      const next = current.includes(String(statusId))
        ? current.filter((s) => !groupIds.includes(s))
        : [...current, ...groupIds.filter((id) => !current.includes(id))];
      return { ...prev, status: next };
    });
  }, [statuses]);

  const handleRemoveRunFilter = useCallback((filterKey) => {
    if (filterKey === "status") {
      setRunFilters({ ...runFilters, status: [] });
    } else if (filterKey === "runDate") {
      setRunFilters({ ...runFilters, runDateFrom: "", runDateTo: "" });
    } else if (filterKey === "state") {
      setRunFilters({ ...runFilters, state: [] });
    } else if (filterKey === "origin") {
      setRunFilters({ ...runFilters, origin: [] });
    }
  }, [runFilters]);

  const handleRunStatusSelect = useCallback((statusName) => {
    setRunFilters((prev) => {
      if (!statusName) {
        return { ...prev, status: [] };
      }
      const current = prev.status || [];
      const next = current.includes(statusName)
        ? current.filter((s) => s !== statusName)
        : [...current, statusName];
      return { ...prev, status: next };
    });
  }, []);

  const dealers = useMemo(() => projects.map((p) => p.dealer).filter(Boolean), [projects]);
  const projectStates = useMemo(() => projects.map((p) => p.state_code).filter(Boolean), [projects]);
  // Runs tab State filter: the Runs tab shows every project, so its list comes from all of them.
  const runProjectStates = useMemo(() => loadedProjects.map((p) => p.state_code).filter(Boolean), [loadedProjects]);

  // Helper to extract calendar date (YYYY-MM-DD) from any date value
  const toDateString = (value) => {
    if (!value) return null;
    if (typeof value === 'string') {
      // If it's already a string, extract just the date part (YYYY-MM-DD)
      return value.split('T')[0];
    }
    const d = new Date(value);
    return d.toISOString().split('T')[0];
  };

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      // Multi-select status filter — OR across selected statuses.
      if (Array.isArray(filters.status) && filters.status.length > 0 && !filters.status.includes(String(p.status_id))) {
        return false;
      }
      if (Array.isArray(filters.permitStatus) && filters.permitStatus.length > 0 && !filters.permitStatus.includes(String(p.permit_status_id))) {
        return false;
      }
      if (Array.isArray(filters.welcomeCallStatus) && filters.welcomeCallStatus.length > 0 && !filters.welcomeCallStatus.includes(String(p.welcome_call_status_id))) {
        return false;
      }
      if (Array.isArray(filters.confirmationStatus) && filters.confirmationStatus.length > 0 && !filters.confirmationStatus.includes(String(p.confirmation_status_id))) {
        return false;
      }
      if (Array.isArray(filters.dealer) && filters.dealer.length > 0 && !filters.dealer.includes(p.dealer)) {
        return false;
      }
      if (Array.isArray(filters.state) && filters.state.length > 0 && !filters.state.includes(p.state_code)) {
        return false;
      }
      
      // Order Received date filter (compare calendar dates only)
      if (filters.orderReceivedFrom || filters.orderReceivedTo) {
        const projectDate = toDateString(p.order_received_at);
        if (projectDate) {
          if (filters.orderReceivedFrom && projectDate < filters.orderReceivedFrom) return false;
          if (filters.orderReceivedTo && projectDate > filters.orderReceivedTo) return false;
        } else if (filters.orderReceivedFrom || filters.orderReceivedTo) {
          return false;
        }
      }
      
      // Scheduled date filter (compare calendar dates only)
      if (filters.scheduledFrom || filters.scheduledTo) {
        const projectDate = toDateString(p.scheduled_project_start);
        if (projectDate) {
          if (filters.scheduledFrom && projectDate < filters.scheduledFrom) return false;
          if (filters.scheduledTo && projectDate > filters.scheduledTo) return false;
        } else if (filters.scheduledFrom || filters.scheduledTo) {
          return false;
        }
      }
      
      // Install date filter (compare calendar dates only)
      if (filters.installFrom || filters.installTo) {
        const projectDate = toDateString(p.install_start);
        if (projectDate) {
          if (filters.installFrom && projectDate < filters.installFrom) return false;
          if (filters.installTo && projectDate > filters.installTo) return false;
        } else if (filters.installFrom || filters.installTo) {
          return false;
        }
      }
      
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const match =
          (p.client_name && p.client_name.toLowerCase().includes(q)) ||
          (p.formatted_address && p.formatted_address.toLowerCase().includes(q)) ||
          (p.city && p.city.toLowerCase().includes(q)) ||
          (p.state && p.state.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [projects, filters]);

  useEffect(() => {
    const currentSearch = filters.search || "";
    const prevSearch = prevSearchRef.current;
    prevSearchRef.current = currentSearch;
    if (currentSearch && currentSearch.length >= 2) {
      const q = currentSearch.toLowerCase();
      const matched = projects.filter((p) => {
        const match =
          (p.client_name && p.client_name.toLowerCase().includes(q)) ||
          (p.formatted_address && p.formatted_address.toLowerCase().includes(q)) ||
          (p.city && p.city.toLowerCase().includes(q)) ||
          (p.state && p.state.toLowerCase().includes(q));
        return match && (p.site_latitude || p.address_latitude) != null && (p.site_longitude || p.address_longitude) != null;
      });
      setSearchResults(matched.length > 0 ? matched : null); // This is for the filter search (project list)
    } else {
      setSearchResults(null);
    }
  }, [filters.search, projects]);

  const selectedProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return projects.find((p) => p.id === selectedProjectId) || null;
  }, [selectedProjectId, projects]);

  const selectedRun = useMemo(() => {
    if (!selectedRunId) return null;
    return runs.find((r) => r.id === selectedRunId) || null;
  }, [selectedRunId, runs]);

  // Edit rights for what is on screen (view-only otherwise). Same rule as the
  // server's Edit Access checks; see the helpers in projectMap.data.js.
  const selectedProjectRun = selectedProject ? projectRunLookup.get(selectedProject.id)?.run || null : null;
  // Projects tab: only project status ticks count (run ticks apply on the Runs tab).
  const canEditSelectedProject = selectedProject ? canEditProjectStatusId(statusTabAccess, selectedProject.status_id) : false;
  const canDeleteSelectedProject = selectedProject ? canEditProjectStatusId(statusTabAccess, selectedProject.status_id) : false;
  const canRemoveSelectedProjectFromRun = selectedProjectRun ? canEditRunStatusName(statusTabAccess, selectedProjectRun.status) : false;
  const canEditSelectedRun = selectedRun ? canEditRunStatusName(statusTabAccess, selectedRun.status) : false;
  const canCreateProject = !statusTabAccess || (statusTabAccess.editableProjectStatusIds || []).length > 0;
  const canCreateRun = !statusTabAccess || (statusTabAccess.editableRunStatusNames || []).length > 0;
  // Comments & files: also on projects and runs this user cannot edit (not for e.g. Viewer).
  const canAttach = canCommentAndAttach(statusTabAccess);
  // Buttons to other Project Map pages show only for roles that have that
  // page's card (loadPageAccess). A missing prop means no restriction.
  const canOpenPage = (key) => !pageAccess || pageAccess[key] === true;

  // Filter runs by search and filters
  const filteredRuns = useMemo(() => {
    return runs.filter((run) => {
      // Multi-select status filter — OR across selected statuses.
      if (
        Array.isArray(runFilters.status) &&
        runFilters.status.length > 0 &&
        !runFilters.status.includes(run.status)
      ) {
        return false;
      }

      // Run date range filter
      const runDate = toDateString(run.run_date);
      if (
        runFilters.runDateFrom &&
        runDate &&
        runDate < runFilters.runDateFrom
      ) {
        return false;
      }

      if (
        runFilters.runDateTo &&
        runDate &&
        runDate > runFilters.runDateTo
      ) {
        return false;
      }

      // Origin filter: only runs that start from a ticked origin.
      if (
        Array.isArray(runFilters.origin) &&
        runFilters.origin.length > 0 &&
        !runFilters.origin.includes(String(run.origin_id))
      ) {
        return false;
      }

      // Search filter
      if (runSearch) {
        const q = runSearch.toLowerCase();
        const searchable = [
          run.run_name,
          run.proj_s_origin_addresses?.origin_name,
          run.team_assigned,
          run.vehicle_assigned,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (!searchable.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [runs, runFilters, runSearch]);

  // ---------------------------------------------------------------------------
  // Which projects get map pins, depending on the active tab.
  //
  // Projects tab: pass every project through unchanged — ProjectMap applies the
  // project filters (status tabs, permit, dealer, dates, ...) to the pins.
  //
  // Runs tab: the RUN status tabs govern the map, overriding the project
  // status filter. A project shows a pin when either:
  //   1. It has NO assigned run yet — always visible, regardless of the run
  //      status filter or the selected run. Business rule: the Runs tab is
  //      where unscheduled projects get assigned to runs, so hiding them would
  //      make that impossible (right-click an unassigned pin → "Add to Run").
  //   2. Its assigned run's status matches the selected run statuses (same
  //      multi-select OR rule as filteredRuns above). With no statuses
  //      selected ("All" tab) every run matches, so all assigned projects show.
  //
  // While a run IS selected, the map focuses on that run: its own stop pins
  // stay (the route line and the "Remove from Run" right-click need them) and
  // unassigned pins stay (the add candidates), but pins belonging to OTHER
  // runs are hidden so the map shows only what this run could look like.
  // ---------------------------------------------------------------------------
  const mapProjects = useMemo(() => {
    if (mode !== "runs") return projects;
    const selectedStatuses = Array.isArray(runFilters.status) ? runFilters.status : [];
    // Filters → State: only pins of projects in the ticked states (empty = every state).
    const selectedStates = Array.isArray(runFilters.state) ? runFilters.state : [];
    // Filters → Origin Address: only pins in the service states of the ticked
    // origins (Setup → Origin Addresses → Service States). An origin with no
    // service states falls back to its own state; one with neither does not
    // narrow the pins. Works alongside State (both must match).
    const selectedOrigins = Array.isArray(runFilters.origin) ? runFilters.origin : [];
    const originStates = origins
      .filter((origin) => selectedOrigins.includes(String(origin.id)))
      .flatMap((origin) =>
        Array.isArray(origin.service_state_codes) && origin.service_state_codes.length > 0
          ? origin.service_state_codes
          : origin.state_code ? [origin.state_code] : []
      );
    // Every assignment, including runs this user's roles cannot see.
    const assignedProjectIds = new Set(allRunProjects.map((rp) => rp.project_id));
    // Runs tab: project statuses do not apply, so start from the full list.
    return loadedProjects.filter((p) => {
      const assignment = projectRunLookup.get(p.id);
      // A run is open: its own stops always stay, whatever the State filter
      // (the route line and "Remove from Run" need them).
      if (selectedRunId && assignment?.run.id === selectedRunId) return true;
      if (selectedStates.length > 0 && !selectedStates.includes(p.state_code)) return false;
      if (originStates.length > 0 && !originStates.includes(p.state_code)) return false;
      // No visible run: show it only when it is truly unassigned (always
      // visible for run assignment). On a run this user's roles cannot see, hide it.
      if (!assignment) return !assignedProjectIds.has(p.id);
      // A run is open: hide every other run's pins.
      if (selectedRunId) return false;
      if (selectedStatuses.length === 0) return true; // "All" — every run matches
      return selectedStatuses.includes(assignment.run.status);
    });
  }, [mode, projects, loadedProjects, allRunProjects, runFilters.status, runFilters.state, runFilters.origin, origins, projectRunLookup, selectedRunId]);

  // Project filters for the map. On the Runs tab the map ignores the project
  // filters entirely (the run status tabs override them) — ProjectMap receives
  // an empty filter object there. See mapProjects above for the full rule.
  const mapFilters = mode === "runs" ? EMPTY_PROJECT_FILTERS : filters;

  const selectedOrigin = useMemo(() => {
    if (!selectedOriginId) return null;
    return origins.find((o) => o.id === selectedOriginId) || null;
  }, [selectedOriginId, origins]);

  const stateColorLookup = useMemo(() => {
    const map = {};
    states.forEach((s) => { map[s.state_code] = s.display_color; });
    return map;
  }, [states]);

  const handleSelectProject = useCallback((id) => { setSelectedProjectId(id); }, []);

  // Bell: days without an update (Setup → General Settings, else 14).
  const staleAfterDays = useMemo(() => getStaleAfterDays(settings), [settings]);
  // Bell: open projects (that this user may see) not updated for that many days.
  const staleProjects = useMemo(() => getStaleProjects(projects, statuses, staleAfterDays), [projects, statuses, staleAfterDays]);
  // Bell: open runs (that this user may see) not updated for that many days.
  const staleRuns = useMemo(() => (canSeeRuns ? getStaleRuns(runs, runStatuses, staleAfterDays) : []), [canSeeRuns, runs, runStatuses, staleAfterDays]);

  // Bell → open a project: go to the Projects tab; if the current status tab or
  // filters hide it, go back to "All" with no filters; then pick it, so the list
  // scrolls to it, the map flies to it and the drawer opens.
  const handleOpenStaleProject = useCallback((projectId) => {
    setMode("projects");
    if (!filteredProjects.some((p) => p.id === projectId)) setFilters({});
    setSelectedProjectId(projectId);
  }, [filteredProjects]);

  // Opened with ?project=<id> (e.g. "Open on map" on the Analytics page):
  // select that project once it is in the list, the same way the bell does.
  const openedFromLinkRef = useRef(false);
  useEffect(() => {
    if (openedFromLinkRef.current) return;
    const id = Number(new URLSearchParams(window.location.search).get("project"));
    if (!Number.isInteger(id) || id <= 0) {
      openedFromLinkRef.current = true;
      return;
    }
    if (!projects.some((project) => project.id === id)) return;
    openedFromLinkRef.current = true;
    handleOpenStaleProject(id);
  }, [projects, handleOpenStaleProject]);

  const handleCloseDrawer = () => { setSelectedProjectId(null); };

  const handleEdit = () => {
    if (selectedProject) { setEditingProject(selectedProject); setShowAddForm(true); }
  };

  const handleMapRightClick = async (lng, lat) => {
    if (!canCreateProject) {
      toastError("Your Project Map roles cannot create projects.", "Project Map");
      return;
    }
    setTempMarker({ lat, lng, loading: true, error: null });
    
    const addressData = await reverseGeocode(lat, lng);
    
    // Validate address data - must have formatted_address and address_line_1
    const isValidAddress = addressData && 
                          addressData.formatted_address && 
                          addressData.address_line_1;
    
    if (isValidAddress) {
      // Preserve the exact clicked coordinates as the site location.
      // The reverse geocoder's coordinates go into address_* fields only.
      setInitialLocation({
        formatted_address: addressData.formatted_address,
        address_line_1: addressData.address_line_1,
        city: addressData.city,
        state: addressData.state,
        state_code: addressData.state_code,
        postal_code: addressData.postal_code,
        country: addressData.country,
        address_latitude: addressData.latitude,
        address_longitude: addressData.longitude,
        site_latitude: lat,   // Exact position where the user clicked
        site_longitude: lng,  // Exact position where the user clicked
        location_source: "map_click",
        location_confirmed: true,
      });
      setShowAddForm(true);
    } else {
      // Invalid location - clear temp marker and show error
      setTempMarker(null);
      toastError("No address detected. Please select a valid location.", "Location");
    }
  };

  const handleMapSearchChange = (query, results) => {
    setSearchQuery(query);
    setMapSearchResults(results || []);
  };

  const handleMapSearchSelect = (result) => {
    if (!result) {
      // Cancellation - clear everything
      setSearchMarker(null);
      setSearchQuery("");
      setMapSearchResults([]);
      return;
    }

    setSearchMarker({
      lat: result.latitude,
      lng: result.longitude,
      data: result,
    });
    
    // Clear the map search results after selection
    setMapSearchResults([]);
  };

  const clearMapSearch = () => {
    setSearchMarker(null);
    setSearchQuery("");
    setMapSearchResults([]);
  };

  const handleSearchMarkerClick = (data) => {
    // If data is null, it's a cancellation request
    if (!data) {
      setSearchMarker(null);
      return;
    }
    if (!canCreateProject) {
      toastError("Your Project Map roles cannot create projects.", "Project Map");
      return;
    }

    // For search results, the searched location IS the exact site location,
    // so both site and address coordinates are the same.
    setInitialLocation({
      formatted_address: data.formatted_address,
      address_line_1: data.address_line_1,
      city: data.city,
      state: data.state,
      state_code: data.state_code,
      postal_code: data.postal_code,
      country: data.country,
      address_latitude: data.latitude,
      address_longitude: data.longitude,
      site_latitude: data.latitude,
      site_longitude: data.longitude,
      location_source: "map_click",
      location_confirmed: true,
    });
    setShowAddForm(true);
  };

  const handleDelete = async () => {
    if (!confirmDeleteId) return;
    setBusy(true);
    try {
      await deleteProject(confirmDeleteId);
      toastSuccess("Project deleted.", "Project Map");
      setConfirmDeleteId(null);
      if (selectedProjectId === confirmDeleteId) setSelectedProjectId(null);
      router.refresh();
    } catch (err) {
      toastError(err?.message || "Failed to delete project.", "Project Map");
    } finally { setBusy(false); }
  };

  const handleSaved = async () => {
    setShowAddForm(false);
    setEditingProject(null);
    setInitialLocation(null);
    setTempMarker(null);
    clearMapSearch();
    if (editingProject?.id && selectedRunId) {
      await refreshRunData();
    }
    router.refresh();
  };

  const handleCloseForm = () => { setShowAddForm(false); setEditingProject(null); setInitialLocation(null); setTempMarker(null); clearMapSearch(); };

  // Recalculate Run: ONE server call (recalculateRunRoute) loads the stops,
  // gets the route and saves the run's totals, stop count and stop numbers.
  // The result is applied here directly, so nothing else is reloaded.
  const handleRecalculate = useCallback(async () => {
    if (!selectedRunId) return;
    const runId = selectedRunId;
    setRecalculating(true);
    try {
      // Use the order just dragged: wait until it is saved before recalculating.
      await stopOrderSaveRef.current;
      const result = await recalculateRunRoute(runId);
      if (selectedRunIdRef.current !== runId) return; // another run was opened meanwhile
      const data = result.segmentData;
      const freshProjects = result.projects || [];
      if (data.hasPartialFailure) setShowRouteErrorModal(true);
      const routeData = { distance: data.totalDistance, duration: data.totalDuration, geometry: data.geometry };
      setRunRouteData(routeData);
      setRunSegmentData(data);
      // Write-through so the route effect (triggered by setRunProjects below)
      // re-serves exactly this route instead of recalculating.
      if (!data.hasPartialFailure) {
        storeRouteCache(runRouteCacheRef.current, runId, {
          fingerprint: buildRouteFingerprint(selectedRun, freshProjects),
          routeData,
          segmentData: data,
        });
      }
      setRunProjects(freshProjects);
      // New totals for this run only (no reload of every run).
      if (result.run) setRuns((prev) => prev.map((r) => (r.id === runId ? { ...r, ...result.run } : r)));
      // The route now matches the stop order again: show distance/time again.
      setStaleRouteRunIds((prev) => {
        if (!prev.has(runId)) return prev;
        const next = new Set(prev);
        next.delete(runId);
        return next;
      });
      toastSuccess("Route recalculated successfully.", "Recalculate");
    } catch (err) {
      console.error("[ProjectMapView] Recalculate failed:", err);
      toastError(err?.message || "Failed to recalculate route.", "Recalculate");
    } finally { setRecalculating(false); }
  }, [selectedRunId, selectedRun]);

  // Opens the status pop-up for the stops of a run that was cancelled or deleted.
  const promptForReleasedStops = useCallback((stops, wasDeleted, releaseToken) => {
    if (!Array.isArray(stops) || stops.length === 0) return;
    setStopPrompt({
      title: wasDeleted ? "Run Deleted" : "Run Cancelled",
      message: wasDeleted
        ? "These projects are no longer on a run. Their statuses have not changed. Choose a new status for any of them, or keep them as they are."
        : "This run was cancelled. Its projects keep their current statuses. Choose a new status for any of them, or keep them as they are.",
      stops,
      releaseToken,
    });
  }, []);

  const handleRunStatusChange = useCallback(async (newStatus) => {
    if (!selectedRunId) return;
    try {
      const updatedRun = await updateRun(selectedRunId, { status: newStatus });

      // When the run cascade fires, updateRun reports the status each project
      // was moved to (repairs and non-repairs land on different statuses).
      // Patch local projects and run details so the UI updates immediately
      // without locking future project edits.
      const cascaded = updatedRun?._cascadedStatusByProjectId;
      if (cascaded && Object.keys(cascaded).length > 0) {
        // The list/map/drawer read the label from the nested relation first,
        // so patch both the status FK and the joined status object.
        const patchProject = (p) => {
          const statusId = cascaded[p.id];
          if (statusId == null) return p;
          const cascadedStatus = statuses.find((s) => s.status_id === statusId) || null;
          return {
            ...p,
            status_id: statusId,
            proj_s_project_status: cascadedStatus ?? p.proj_s_project_status,
          };
        };
        setProjects((prev) => prev.map(patchProject));
        setRunProjects((prev) =>
          prev.map((mapping) =>
            mapping.proj_t_projects
              ? { ...mapping, proj_t_projects: patchProject(mapping.proj_t_projects) }
              : mapping
          )
        );
      }

      await refreshRuns();
      toastSuccess("Run status updated.", "Runs");
      promptForReleasedStops(updatedRun?._releasedStops, false, updatedRun?._releaseToken);
    } catch (err) {
      console.error("[ProjectMapView] Failed to update run status:", err);
      toastError(err?.message || "Failed to update run status.", "Runs");
      throw err; // rethrow so RunDetailPanel keeps its editor open for retry
    }
  }, [selectedRunId, refreshRuns, statuses, promptForReleasedStops]);

  const handleSelectRun = (id) => {
    console.log("[DEBUG] handleSelectRun:", id);
    setIsLoadingRunDetails(true);
    setSelectedRunId(id);
    setSelectedProjectId(null);
    setRunProjects([]);
    setRunRouteData(null);
    setRunSegmentData(null);
    setRunRouteLoading(false);
    setRunReloadKey((k) => k + 1);
  };

  // Bell → open a run: go to the Runs tab; if the run status tab, filters or
  // search hide it, show all runs; then select it (same as clicking it in the list).
  const handleOpenStaleRun = (runId) => {
    setMode("runs");
    if (!filteredRuns.some((run) => run.id === runId)) {
      setRunFilters({ status: [] });
      setRunSearch("");
    }
    handleSelectRun(runId);
  };

  const handleCloseRunDetail = () => {
    clearRunState();
  };

  const handleEditRun = () => {
    if (selectedRun) { setEditingRun(selectedRun); setShowRunForm(true); }
  };

  const handleDeleteRun = async () => {
    if (!confirmDeleteRunId) return;
    setBusy(true);
    try {
      const deleted = await deleteRun(confirmDeleteRunId);
      toastSuccess("Run deleted.", "Runs");
      // Clear ALL run-related state
      clearRunState();
      await refreshRuns();
      promptForReleasedStops(deleted?.releasedStops, true, deleted?.releaseToken);
    } catch (err) {
      toastError(err?.message || "Failed to delete run.", "Runs");
    } finally { setBusy(false); }
  };

  // `result` is what RunForm saved: a deleted run carries `releasedStops`, a cancelled one `_releasedStops`.
  const handleRunSaved = (result) => {
    setShowRunForm(false);
    setEditingRun(null);
    refreshRuns();
    if (result?.releasedStops) promptForReleasedStops(result.releasedStops, true, result.releaseToken);
    else promptForReleasedStops(result?._releasedStops, false, result?._releaseToken);
  };
  const handleCloseRunForm = () => { setShowRunForm(false); setEditingRun(null); };

  // Re-fetches the currently selected run's details (stop list + header).
  // Called by user actions AND by the realtime/polling sync passes.
  //
  // Race safety: because syncs can fire at any moment, a response that was
  // STARTED for run A may land AFTER the user has already switched to run B.
  // Without guards it would overwrite B's panel with A's stops (the "all runs
  // show the same details" bug). Two guards prevent that:
  //   1. selectedRunIdRef — the response is discarded if the selection changed
  //      while the fetch was in flight.
  //   2. runRequestIdRef  — shared with the selection-load effect, so whichever
  //      request started LAST owns the panel and older ones cannot clobber it.
  const refreshRunData = useCallback(async () => {
    const runId = selectedRunIdRef.current;
    if (!runId) return;
    const requestId = ++runRequestIdRef.current;
    try {
      const details = await loadRunDetails(runId);
      if (selectedRunIdRef.current !== runId || requestId !== runRequestIdRef.current) {
        return; // stale — a newer selection/fetch owns the panel now
      }
      if (!details.run) {
        // Run no longer exists — clear all run state
        clearRunState();
        await refreshRuns();
        return;
      }
      const projects = details.projects || [];
      setRunProjects(projects);
      // Only write the stops count when it actually differs. Writing the same
      // value still emits a realtime UPDATE event on the run row, which would
      // make every client sync again — an endless loop with no real changes.
      if (Number(details.run.stops) !== projects.length) {
        await updateRunStopsCount(runId, projects.length);
      }
      await refreshRuns();
      await refreshRunProjects();
    } catch (err) {
      console.error("[ProjectMapView] Failed to refresh run data:", err);
    }
  }, [refreshRuns, refreshRunProjects, clearRunState]);

  // Re-fetches the project list from the database. The page's initial list
  // comes from the server component, so this is the only way to refresh it
  // from the browser (pins, project list, and the detail drawer all render
  // from the `projects` state).
  const refreshProjects = useCallback(async () => {
    try {
      const freshProjects = await loadProjects();
      setProjects(freshProjects);
    } catch (err) {
      console.error("[ProjectMapView] Failed to refresh projects:", err);
    }
  }, []);

  // One sync pass triggered by useProjectMapRealtime (or the polling fallback)
  // whenever ANY user (including this one on another tab) changes a project, a
  // run, or a run assignment. ONE server call (loadProjectMapSync) reloads
  // everything the UI renders from:
  //   - projects      → map pins (Projects tab), project list, detail drawer
  //   - runs          → runs list, status tabs, run panel header
  //   - run assignments → Assigned Run lookups, Runs-tab pin rules
  //   - the open run's stops (route line follows them), with the same race
  //     guards and stops-count rule as refreshRunData.
  const handleRemoteSync = useCallback(async () => {
    const runId = selectedRunIdRef.current;
    const requestId = runId ? ++runRequestIdRef.current : null;
    const stopOrderVersion = stopOrderVersionRef.current;
    const stopOrderSavingAtStart = Boolean(pendingStopOrderRef.current || stopOrderSaveRef.current);
    try {
      const sync = await loadProjectMapSync(runId || null);
      // A stop order dropped on this screen was not saved yet when this sync
      // read the database (or changed since): keep the order on screen.
      const stopOrderChanging = stopOrderSavingAtStart
        || Boolean(pendingStopOrderRef.current || stopOrderSaveRef.current)
        || stopOrderVersionRef.current !== stopOrderVersion;
      setProjects(sync.projects);
      setRuns(sync.runs);
      if (!stopOrderChanging) setAllRunProjects(sync.runProjects);
      if (!runId) return;
      if (selectedRunIdRef.current !== runId || requestId !== runRequestIdRef.current) {
        return; // stale — a newer selection/fetch owns the panel now
      }
      const details = sync.runDetails;
      if (!details?.run) {
        // Run no longer exists — clear all run state
        clearRunState();
        return;
      }
      if (stopOrderChanging) return;
      const stops = details.projects || [];
      setRunProjects(stops);
      // Only write the stops count when it actually differs (same rule as
      // refreshRunData): the write emits a realtime event, so the next sync
      // finds it matching and stops there.
      if (Number(details.run.stops) !== stops.length) {
        await updateRunStopsCount(runId, stops.length);
      }
    } catch (err) {
      console.error("[ProjectMapView] Sync failed:", err);
    }
  }, [clearRunState]);

  // Live multi-user sync (Supabase Realtime). No-op when the connection
  // cannot be established — see the hook's docs for the failure modes.
  const realtimeConnected = useProjectMapRealtime(handleRemoteSync);

  // Polling safety net: only while realtime is not connected (CHANNEL_ERROR,
  // network blocking websockets, RLS pending, or still connecting), so changes
  // are still picked up within ~30 seconds. Off while realtime is healthy to
  // save server calls.
  useProjectMapPolling(handleRemoteSync, !realtimeConnected);

  // Right-click → Add to Run. On a run with a date the stop's arrival window is
  // set to the run date (12:00 AM, see addProjectToRun), so ask first unless it
  // already has exactly that. "Yes" adds it and changes the date; "No" adds it
  // and keeps its own date; closing the dialog (X) cancels.
  const handleAddProjectToRun = (projectId) => {
    if (!selectedRunId) return;
    const runDate = selectedRun?.run_date ? String(selectedRun.run_date).slice(0, 10) : "";
    if (!runDate) {
      addProjectToSelectedRun(projectId);
      return;
    }
    const project = loadedProjects.find((p) => String(p.id) === String(projectId));
    const arrival = `${runDate}T00:00`;
    const alreadyOnRunDate = [project?.install_start, project?.install_end].every((value) => String(value || "").slice(0, 16) === arrival);
    if (alreadyOnRunDate) {
      addProjectToSelectedRun(projectId);
      return;
    }
    setConfirmAddProject({ projectId, clientName: project?.client_name || "This project", runDate });
  };

  // Yes: add and change the arrival date to the run date. No: add and keep the project's own date.
  const handleConfirmAddProject = async (keepArrival) => {
    const projectId = confirmAddProject?.projectId;
    setConfirmAddProject(null);
    if (projectId != null) await addProjectToSelectedRun(projectId, { keepArrival });
  };

  const addProjectToSelectedRun = async (projectId, { keepArrival = false } = {}) => {
    if (!selectedRunId) return;
    setBusy(true);
    try {
      await addProjectToRun(selectedRunId, projectId, runProjects.length, { keepArrival });
      toastSuccess("Project added to run.", "Runs");
      await refreshRunData();
      await refreshRunProjects();
      // Its status may have changed to match the run.
      await refreshProjects();
    } catch (err) {
      toastError(err?.message || "Failed to add project to run.", "Runs");
    } finally { setBusy(false); }
  };

  const handleRemoveProjectFromRun = async (runProjectId) => {
    setBusy(true);
    try {
      // The server returns the released stop and a signed note for the status pop-up.
      const removed = await removeProjectFromRun(runProjectId);
      toastSuccess("Project removed from run.", "Runs");
      await refreshRunData();
      await refreshRunProjects();
      if (removed?.releasedStops?.length) {
        setStopPrompt({
          title: "Project Removed from Run",
          message: "This project is no longer on a run. Its status has not changed. Choose its status now, or keep it as is.",
          stops: removed.releasedStops,
          releaseToken: removed.releaseToken,
        });
      }
    } catch (err) {
      toastError(err?.message || "Failed to remove project.", "Runs");
    } finally { setBusy(false); }
  };

  // StopStatusPrompt saved at least one status: close it and reload the projects.
  const handleStopPromptSaved = async () => {
    setStopPrompt(null);
    await refreshProjects();
  };

  // Unassign entry point for the Project Detail Drawer's "×" button, keyed by
  // PROJECT id (the drawer doesn't know the run-project row id). Resolves the
  // row id from projectRunLookup and reuses handleRemoveProjectFromRun — the
  // exact same action, toasts and refreshes the Runs tab uses — so every
  // unassign path stays in sync.
  const handleRemoveProjectFromRunById = async (projectId) => {
    const assignment = projectRunLookup.get(projectId);
    if (!assignment?.runProjectId) return;
    await handleRemoveProjectFromRun(assignment.runProjectId);
  };

  const handleEditStopNote = (runProject) => {
    const proj = runProject.proj_t_projects || {};
    setEditingStopNote({
      runProjectId: runProject.id,
      projectId: runProject.project_id,
      notes: runProject.notes || "",
      clientName: proj.client_name || "Untitled",
    });
  };

  const handleSaveStopNote = async () => {
    if (!editingStopNote) return;
    setBusy(true);
    try {
      await updateStopNote(editingStopNote.runProjectId, editingStopNote.notes);
      toastSuccess("Stop note saved.", "Runs");
      setProjects((currentProjects) =>
        currentProjects.map((project) =>
          project.id === editingStopNote.projectId
            ? { ...project, project_notes: editingStopNote.notes }
            : project
        )
      );
      setRunProjects((currentRunProjects) =>
        currentRunProjects.map((rp) =>
          rp.id === editingStopNote.runProjectId
            ? {
                ...rp,
                notes: editingStopNote.notes,
                proj_t_projects: {
                  ...rp.proj_t_projects,
                  project_notes: editingStopNote.notes,
                },
              }
            : rp
        )
      );
      setEditingStopNote(null);
      await refreshRunData();
    } catch (err) {
      toastError(err?.message || "Failed to save stop note.", "Runs");
    } finally { setBusy(false); }
  };

  const handleEditStopDate = (runProject) => {
    const proj = runProject.proj_t_projects || {};
    // datetime-local inputs require "YYYY-MM-DDTHH:mm" with no seconds/offset
    const toLocalInput = (val) => {
      if (!val) return "";
      return String(val).slice(0, 16);
    };
    setEditingStopDate({
      projectId: runProject.project_id,
      clientName: proj.client_name || "Untitled",
      installStart: toLocalInput(proj.install_start),
      installEnd: toLocalInput(proj.install_end),
    });
  };

  const handleSaveStopDate = async () => {
    if (!editingStopDate) return;
    setBusy(true);
    try {
      await updateProject(editingStopDate.projectId, {
        install_start: editingStopDate.installStart || null,
        install_end: editingStopDate.installEnd || null,
        updated_by: null,
      }, { viaRunId: selectedRunId });

      // Targeted local state patch so the UI reflects the change
      // immediately (button icon flips to "filled"), without a reload.
      setProjects((prev) =>
        prev.map((p) =>
          p.id === editingStopDate.projectId
            ? { ...p, install_start: editingStopDate.installStart || null, install_end: editingStopDate.installEnd || null }
            : p
        )
      );
      setRunProjects((prev) =>
        prev.map((rp) =>
          rp.project_id === editingStopDate.projectId
            ? { ...rp, proj_t_projects: { ...rp.proj_t_projects, install_start: editingStopDate.installStart || null, install_end: editingStopDate.installEnd || null } }
            : rp
        )
      );

      setEditingStopDate(null);
      toastSuccess("Arrival window updated.", "Runs");
    } catch (err) {
      toastError(err?.message || "Failed to update arrival window.", "Runs");
    } finally { setBusy(false); }
  };

  const handleEditStopInvoice = (runProject) => {
    const proj = runProject.proj_t_projects || {};
    setEditingStopInvoice({
      projectId: runProject.project_id,
      clientName: proj.client_name || runProject.clientName || "",
      invoiceNumber: proj.invoice_number || "",
    });
  };

  const handleSaveStopInvoice = async () => {
    if (!editingStopInvoice) return;
    setBusy(true);
    try {
      await updateProject(editingStopInvoice.projectId, {
        invoice_number: editingStopInvoice.invoiceNumber || null,
        updated_by: null,
      }, { viaRunId: selectedRunId });

      // Targeted local state patch so the button's color/weight updates
      // immediately, without a full reload.
      setProjects((prev) =>
        prev.map((p) =>
          p.id === editingStopInvoice.projectId
            ? { ...p, invoice_number: editingStopInvoice.invoiceNumber || null }
            : p
        )
      );
      setRunProjects((prev) =>
        prev.map((rp) =>
          rp.project_id === editingStopInvoice.projectId
            ? { ...rp, proj_t_projects: { ...rp.proj_t_projects, invoice_number: editingStopInvoice.invoiceNumber || null } }
            : rp
        )
      );

      setEditingStopInvoice(null);
      toastSuccess("Invoice number updated.", "Runs");
    } catch (err) {
      toastError(err?.message || "Failed to update invoice number.", "Runs");
    } finally { setBusy(false); }
  };

  // Quick Confirmation Status edit from a run stop (same path as Invoice).
  const handleEditStopConfirmation = (runProject) => {
    const proj = runProject.proj_t_projects || {};
    setEditingStopConfirmation({
      projectId: runProject.project_id,
      clientName: proj.client_name || runProject.clientName || "",
      confirmationStatusId: proj.confirmation_status_id != null ? String(proj.confirmation_status_id) : "",
    });
  };

  // Instant: the stop's "Confirmation:" line, the button color, the drawer and
  // the map card change at once and the window closes; the save runs in the
  // background. If it fails, the previous value is put back.
  const handleSaveStopConfirmation = async () => {
    if (!editingStopConfirmation) return;
    const { projectId, confirmationStatusId } = editingStopConfirmation;
    const runId = selectedRunId;
    const statusId = confirmationStatusId ? Number(confirmationStatusId) : null;
    const statusRow = statusId != null ? confirmationStatuses.find((s) => s.id === statusId) || null : null;
    const previousProject = runProjects.find((rp) => rp.project_id === projectId)?.proj_t_projects || {};
    const previousId = previousProject.confirmation_status_id ?? null;
    const previousRow = previousProject.proj_s_confirmation_status ?? null;

    const applyConfirmation = (id, row) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, confirmation_status_id: id } : p))
      );
      setRunProjects((prev) =>
        prev.map((rp) =>
          rp.project_id === projectId
            ? { ...rp, proj_t_projects: { ...rp.proj_t_projects, confirmation_status_id: id, proj_s_confirmation_status: row } }
            : rp
        )
      );
    };

    applyConfirmation(statusId, statusRow);
    setEditingStopConfirmation(null);
    try {
      await updateProject(projectId, {
        confirmation_status_id: statusId,
        updated_by: null,
      }, { viaRunId: runId });
    } catch (err) {
      applyConfirmation(previousId, previousRow);
      toastError(err?.message || "Failed to update confirmation status.", "Runs");
    }
  };

  const handleEditProjectPrice = (runProject) => {
    const proj = runProject.proj_t_projects || {};
    setEditingProjectPrice({
      projectId: runProject.project_id,
      clientName: proj.client_name || "Untitled",
      currentPrice: proj.project_subtotal != null ? String(proj.project_subtotal) : "",
    });
    setPriceValue(proj.project_subtotal != null ? String(proj.project_subtotal) : "");
  };

  const handleSaveProjectPrice = async () => {
    if (!editingProjectPrice) return;
    setBusy(true);
    try {
      const numValue = parseFloat(priceValue);
      if (isNaN(numValue) || numValue < 0) {
        throw new Error("Please enter a valid price.");
      }

      await updateProject(editingProjectPrice.projectId, {
        project_subtotal: numValue,
        updated_by: null,
      }, { viaRunId: selectedRunId });

      // Targeted local state patch
      setProjects((prev) =>
        prev.map((p) =>
          p.id === editingProjectPrice.projectId
            ? { ...p, project_subtotal: numValue }
            : p
        )
      );
      setRunProjects((prev) =>
        prev.map((rp) =>
          rp.project_id === editingProjectPrice.projectId
            ? { ...rp, proj_t_projects: { ...rp.proj_t_projects, project_subtotal: numValue } }
            : rp
        )
      );

      setEditingProjectPrice(null);
      setPriceValue("");
      toastSuccess("Project price updated.", "Runs");
    } catch (err) {
      toastError(err?.message || "Failed to update project price.", "Runs");
    } finally { setBusy(false); }
  };

  // Saves dropped stop orders one at a time. Only the latest waiting order is
  // sent, so fast drags never race each other. If a save fails (and nothing
  // newer is waiting), the saved order is reloaded.
  const flushStopOrder = useCallback(() => {
    if (stopOrderSaveRef.current) return stopOrderSaveRef.current;
    const saving = (async () => {
      while (pendingStopOrderRef.current) {
        const { runId, ids } = pendingStopOrderRef.current;
        pendingStopOrderRef.current = null;
        try {
          await reorderRunStops(runId, ids);
        } catch (err) {
          toastError(err?.message || "Failed to save the stop order.", "Runs");
          if (!pendingStopOrderRef.current && selectedRunIdRef.current === runId) await refreshRunData();
        }
      }
    })();
    stopOrderSaveRef.current = saving.finally(() => { stopOrderSaveRef.current = null; });
    return stopOrderSaveRef.current;
  }, [refreshRunData]);

  // Drag-and-drop reorder: instant. The list renumbers at once and the order is
  // saved in the background. The route line, distance and time are NOT redone
  // here; the panel shows "—" until the user clicks Recalculate Run.
  const handleReorderStops = (fromIndex, toIndex) => {
    if (!selectedRunId || runProjects.length === 0 || fromIndex === toIndex) return;
    const runId = selectedRunId;
    const updated = [...runProjects];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    const reordered = updated.map((rp, idx) => ({ ...rp, stop_sequence: idx }));
    const sequenceById = new Map(reordered.map((rp) => [rp.id, rp.stop_sequence]));
    stopOrderVersionRef.current += 1;
    setStaleRouteRunIds((prev) => (prev.has(runId) ? prev : new Set(prev).add(runId)));
    setRunProjects(reordered);
    // Keeps "Run: … (2nd stop)" labels on the map in step without a reload.
    setAllRunProjects((prev) => prev.map((rp) => (sequenceById.has(rp.id) ? { ...rp, stop_sequence: sequenceById.get(rp.id) } : rp)));
    pendingStopOrderRef.current = { runId, ids: reordered.map((rp) => rp.id) };
    flushStopOrder();
  };

  // Clear selected run if it's no longer in filtered list
  useEffect(() => {
    if (selectedRunId && !filteredRuns.find((r) => r.id === selectedRunId)) {
      setSelectedRunId(null);
      setRunProjects([]);
      setRunRouteData(null);
      setRunSegmentData(null);
    }
  }, [filteredRuns, selectedRunId]);

  // Load run details when selected — with race condition protection.
  //
  // Loading contract (shared with the route effect below): the Run Detail
  // Panel's spinner is `isLoadingRunDetails || runRouteLoading`, i.e. it
  // stays up until BOTH the stop data and the OSRM route have arrived and
  // are displayed. This effect owns the details half; the route effect owns
  // the route half. Both sides clear on failure too, so the spinner can
  // never get stuck.
  useEffect(() => {
    if (!selectedRunId) {
      setRunProjects([]);
      setIsLoadingRunDetails(false);
      return;
    }
    const requestId = ++runRequestIdRef.current;
    let cancelled = false;
    setIsLoadingRunDetails(true);
    setBusy(true);
    loadRunDetails(selectedRunId)
      .then((details) => {
        if (!cancelled && requestId === runRequestIdRef.current) {
          setRunProjects(details.projects || []);
        }
      })
      .catch((err) => {
        console.error("[ProjectMapView] Failed to load run details:", err);
        if (!cancelled && requestId === runRequestIdRef.current) {
          toastError(err?.message || "Failed to load run details.", "Runs");
        }
      })
      .finally(() => {
        if (!cancelled && requestId === runRequestIdRef.current) {
          setBusy(false);
          // Details half done (or failed) — the route half is tracked by
          // runRouteLoading in the route effect below.
          setIsLoadingRunDetails(false);
        }
      });
    return () => { cancelled = true; };
  }, [selectedRunId, runReloadKey]);

  // Calculate multi-stop route for runs.
  //
  // Performance: the route is a pure function of its inputs — origin
  // coordinates plus ordered stop coordinates — and the OSRM demo server is
  // slow. Results are therefore cached per run, keyed by a fingerprint of
  // exactly those inputs:
  //   - Cache HIT  → reuse instantly (no network, no spinner). This makes
  //     re-opening a recently viewed run instant, and it stops the
  //     realtime/polling sync from re-calling OSRM every pass — a sync
  //     replaces the runProjects array even when nothing changed, which
  //     re-runs this effect; the fingerprint check absorbs that.
  //   - Cache MISS → calculate and store. Stops added/removed/REORDERED or
  //     an origin change all alter the fingerprint, so the cache
  //     self-invalidates with no manual invalidation logic.
  // Only successful results are cached, so a transient OSRM outage is
  // retried on the next pass instead of being pinned.
  useEffect(() => {
    if (mode !== "runs" || !selectedRunId || runProjects.length === 0) {
      setRunRouteData(null); setRunSegmentData(null);
      setRunRouteLoading(false);
      return;
    }
    const origin = selectedRun?.proj_s_origin_addresses;
    if (!origin || origin.latitude == null || origin.longitude == null) {
      setRunRouteData(null);
      setRunRouteLoading(false);
      return;
    }

    // Stops reordered by hand: keep this run's last drawn route (or none) and
    // do not recalculate; Recalculate Run redraws it for the new order.
    if (staleRouteRunIds.has(selectedRunId)) {
      const lastRoute = runRouteCacheRef.current.get(selectedRunId);
      setRunRouteData(lastRoute?.routeData || null);
      setRunSegmentData(lastRoute?.segmentData || null);
      setRunRouteLoading(false);
      return;
    }

    const fingerprint = buildRouteFingerprint(selectedRun, runProjects);
    const cached = runRouteCacheRef.current.get(selectedRunId);
    if (cached && cached.fingerprint === fingerprint) {
      setRunRouteData(cached.routeData);
      setRunSegmentData(cached.segmentData);
      setRunRouteLoading(false);
      return;
    }

    let cancelled = false;
    setRunRouteLoading(true);
    computeRunSegmentData(selectedRun, runProjects)
      .then((data) => {
        if (!cancelled) {
          if (!data) {
            setRunRouteData(null); setRunSegmentData(null); setRunRouteLoading(false); return;
          }
          if (data.hasPartialFailure) setShowRouteErrorModal(true);
          const routeData = { distance: data.totalDistance, duration: data.totalDuration, geometry: data.geometry };
          setRunRouteData(routeData);
          setRunSegmentData(data);
          if (!data.hasPartialFailure) {
            storeRouteCache(runRouteCacheRef.current, selectedRunId, { fingerprint, routeData, segmentData: data });
          }
          // Repairs are not revenue, so they are left out of the run's saved subtotal.
          const subtotal = splitRunAmounts(runProjects).revenue;
          // Only write the estimates when they actually changed. updateRun
          // always bumps updated_at, so an unconditional write here would
          // change the data version on EVERY sync pass — making every client
          // re-sync and re-recalculate in an endless loop with no real
          // changes. null is normalized so a genuine first write still lands.
          const normalize = (v) => (v == null ? null : Number(v));
          const estimatesChanged =
            normalize(selectedRun?.estimated_distance) !== normalize(data.totalDistance) ||
            normalize(selectedRun?.estimated_duration) !== normalize(data.totalDuration) ||
            normalize(selectedRun?.estimated_subtotal) !== normalize(subtotal);
          if (estimatesChanged) {
            updateRun(selectedRunId, { estimated_distance: data.totalDistance, estimated_duration: data.totalDuration, estimated_subtotal: subtotal }).catch((err) => console.error("[ProjectMapView] Failed to save route estimates:", err));
          }
        }
      })
      .catch((err) => {
        if (!cancelled) { console.error("[ProjectMapView] Route calculation failed:", err); toastError(err?.message || "Failed to calculate route.", "Route"); setRunRouteData(null); setRunSegmentData(null); }
      })
      .finally(() => {
        // Route half of the Run Detail Panel's spinner: runRouteLoading is
        // combined with isLoadingRunDetails (see the details-load effect for
        // the full loading contract), so the panel stays in its loading
        // state until BOTH the stop data and this route have arrived.
        // Clearing on failure as well as success guarantees the spinner
        // can never get stuck.
        if (!cancelled) setRunRouteLoading(false);
      });
    return () => { cancelled = true; };
  }, [mode, selectedRunId, runProjects, staleRouteRunIds]);

  // Calculate route when origin or selected project changes
  useEffect(() => {
    if (!selectedOrigin || !selectedProject) { setRouteData(null); return; }
    const destLat = selectedProject.site_latitude || selectedProject.address_latitude;
    const destLng = selectedProject.site_longitude || selectedProject.address_longitude;
    if (selectedOrigin.latitude == null || selectedOrigin.longitude == null || destLat == null || destLng == null) { setRouteData(null); return; }
    let cancelled = false;
    setRouteLoading(true);
    calculateRoute(selectedOrigin.latitude, selectedOrigin.longitude, destLat, destLng)
      .then((data) => { if (!cancelled) setRouteData(data); })
      .catch((err) => { if (!cancelled) { toastError(err?.message || "Failed to calculate route.", "Route"); setRouteData(null); } })
      .finally(() => { if (!cancelled) setRouteLoading(false); });
    return () => { cancelled = true; };
  }, [selectedOrigin, selectedProject]);

  const routeInfo = useMemo(() => {
    if (!routeData) return null;
    const distMi = (routeData.distance / 1609.344).toFixed(1);
    const mins = Math.round(routeData.duration / 60);
    return { distance: `${distMi} mi`, duration: `${mins} min${mins !== 1 ? "s" : ""}` };
  }, [routeData]);

  return (
    <div style={{ display: "flex", flexDirection: "column", background: "#f8fafc", overflow: "hidden", height: "100vh" }}>
      <div style={{ padding: "2px 10px", background: "#fff", borderBottom: "1px solid #e2e8f0", flexShrink: 0, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "12px", fontWeight: 600, color: "#1e293b", lineHeight: "1.2" }}>Projects Map</h2>
          <p style={{ margin: "1px 0 0", fontSize: "9px", color: "#64748b", lineHeight: "1.2" }}>View and track project locations, schedules, and statuses on an interactive map.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11px", color: "#1e293b", cursor: "pointer", whiteSpace: "nowrap" }}>
            <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
            Show Labels
          </label>
          <StaleProjectsBell items={staleProjects} statuses={statuses} onOpenProject={handleOpenStaleProject}
            runItems={staleRuns} runStatuses={runStatuses} onOpenRun={handleOpenStaleRun}
            mode={mode} showRuns={canSeeRuns} staleAfterDays={staleAfterDays} />
        </div>
      </div>

      <div style={{ display: "flex", borderBottom: "1px solid #e2e8f0", background: "#fff", flexShrink: 0 }}>
        <button onClick={() => setMode("projects")} style={{ padding: "6px 16px", fontSize: "12px", fontWeight: mode === "projects" ? 600 : 400, border: "none", borderBottom: mode === "projects" ? "2px solid #1e293b" : "2px solid transparent", background: mode === "projects" ? "#f8fafc" : "#fff", color: mode === "projects" ? "#1e293b" : "#64748b", cursor: "pointer" }}>Projects</button>
        {canSeeRuns && (
          <>
            <button onClick={() => setMode("runs")} style={{ padding: "6px 16px", fontSize: "12px", fontWeight: mode === "runs" ? 600 : 400, border: "none", borderBottom: mode === "runs" ? "2px solid #1e293b" : "2px solid transparent", background: mode === "runs" ? "#f8fafc" : "#fff", color: mode === "runs" ? "#1e293b" : "#64748b", cursor: "pointer" }}>Runs</button>
            {canOpenPage("runMaster") && (
              <button onClick={() => { startNavbarLoader(); router.push("/project-map/run-master"); }} style={{ padding: "6px 16px", fontSize: "12px", fontWeight: 400, border: "none", borderBottom: "2px solid transparent", background: "#fff", color: "#64748b", cursor: "pointer" }}>📋 Run Master List</button>
            )}
            {canOpenPage("calendar") && (
              <button onClick={() => { startNavbarLoader(); router.push("/project-map/calendar"); }} style={{ padding: "6px 16px", fontSize: "12px", fontWeight: 400, border: "none", borderBottom: "2px solid transparent", background: "#fff", color: "#64748b", cursor: "pointer" }}>📅 Run Calendar</button>
            )}
          </>
        )}
        {canOpenPage("analytics") && (
          <button onClick={() => { startNavbarLoader(); router.push("/project-map/analytics"); }} style={{ padding: "6px 16px", fontSize: "12px", fontWeight: 400, border: "none", borderBottom: "2px solid transparent", background: "#fff", color: "#64748b", cursor: "pointer" }}>📊 Analytics</button>
        )}
        {canOpenPage("asanaImport") && (
          <button onClick={() => { startNavbarLoader(); router.push(PROJECT_MAP_PAGES.asanaImport); }} style={{ padding: "6px 16px", fontSize: "12px", fontWeight: 400, border: "none", borderBottom: "2px solid transparent", background: "#fff", color: "#64748b", cursor: "pointer" }}>Asana Import</button>
        )}
        <button onClick={() => { startNavbarLoader(); router.push("/project-map/user-guide"); }} style={{ padding: "6px 16px", fontSize: "12px", fontWeight: 400, border: "none", borderBottom: "2px solid transparent", background: "#fff", color: "#64748b", cursor: "pointer" }}>User Guide</button>
      </div>

      {mode === "projects" && (
        <div style={{ background: "#fff", borderBottom: "1px solid #e2e8f0", flexShrink: 0 }}>
          <ProjectStatusTabs
            statuses={statuses}
            selectedStatuses={filters.status || []}
            onSelectStatus={handleProjectStatusSelect}
            visibleStatusIds={visibleTabStatusIds}
          />
        </div>
      )}

      {mode === "runs" && (
        <div style={{ background: "#fff", borderBottom: "1px solid #e2e8f0", flexShrink: 0 }}>
          <RunStatusTabs
            runStatuses={visibleRunStatuses}
            selectedStatuses={runFilters.status || []}
            onSelectStatus={handleRunStatusSelect}
          />
        </div>
      )}

      {mode === "projects" ? (
        <div style={{ padding: "4px 10px", background: "#fff", borderBottom: "1px solid #e2e8f0", flexShrink: 0 }}>
          <MapSearch 
            value={searchQuery} 
            onChange={handleMapSearchChange} 
            onSelect={handleMapSearchSelect} 
            results={mapSearchResults}
          />
        </div>
      ) : (
        <div style={{ padding: "4px 10px", background: "#fff", borderBottom: "1px solid #e2e8f0", flexShrink: 0 }}>
          <input
            type="text"
            placeholder="🔍 Search runs..."
            value={runSearch}
            onChange={(e) => setRunSearch(e.target.value)}
            style={{
              width: "100%",
              padding: "4px 8px",
              fontSize: "12px",
              border: "1px solid #e2e8f0",
              borderRadius: "3px",
              outline: "none",
            }}
          />
        </div>
      )}

      {mode === "projects" && (
        <FilterChips filters={filters} onRemoveFilter={handleRemoveFilter} statuses={statuses} permitStatuses={permitStatuses} welcomeCallStatuses={welcomeCallStatuses} confirmationStatuses={confirmationStatuses} />
      )}

      {mode === "runs" && (
        <RunFilterChips runFilters={runFilters} onRemoveFilter={handleRemoveRunFilter} origins={origins} />
      )}

      <div style={{ flex: 1, display: "flex", position: "relative", overflow: "hidden", minHeight: 0 }}>
        <div style={{ width: "240px", minWidth: "240px", flexShrink: 0, zIndex: 10, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {mode === "projects" ? (
            <>
              <FilterBar statuses={statuses} permitStatuses={permitStatuses} welcomeCallStatuses={welcomeCallStatuses} confirmationStatuses={confirmationStatuses} dealers={dealers} states={projectStates} filters={filters} onFilterChange={setFilters} />
              <ProjectList projects={projects} selectedProjectId={selectedProjectId} onSelectProject={handleSelectProject} filters={filters} statuses={statuses} />
            </>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "4px 10px", borderBottom: "1px solid #e2e8f0", background: "#fff", flexShrink: 0 }}>
                <RunFilterPanel runFilters={runFilters} onFilterChange={setRunFilters} runStatuses={visibleRunStatuses} states={runProjectStates} origins={origins} />
                {canCreateRun && (
                  <button onClick={() => { setEditingRun(null); setShowRunForm(true); }} style={{ padding: "3px 10px", fontSize: "12px", borderRadius: "3px", border: "none", background: "#16a34a", color: "#fff", cursor: "pointer", whiteSpace: "nowrap" }}>+ New Run</button>
                )}
              </div>
              <RunList runs={filteredRuns} selectedRunId={selectedRunId} onSelectRun={handleSelectRun} isLoading={isLoadingRunDetails} />
            </>
          )}
        </div>

        <div style={{ flex: 1, position: "relative", minHeight: 0, minWidth: 0 }}>
          <ProjectMap projects={mapProjects} selectedProjectId={selectedProjectId} onSelectProject={handleSelectProject} filters={mapFilters} selectedOrigin={selectedOrigin} routeData={routeData} stateColorLookup={stateColorLookup} statuses={statuses} buildingCategories={buildingCategories} permitStatuses={permitStatuses} welcomeCallStatuses={welcomeCallStatuses} confirmationStatuses={confirmationStatuses} searchResults={searchResults} mode={mode} runs={runs} selectedRunId={selectedRunId} runProjects={runProjects} runRouteData={runRouteData} onAddToRun={canEditSelectedRun ? handleAddProjectToRun : null} onRemoveFromRun={canEditSelectedRun ? handleRemoveProjectFromRun : null} projectRunLookup={projectRunLookup} showLabels={showLabels} onMapRightClick={handleMapRightClick} canCreateProject={canCreateProject} tempMarker={tempMarker} searchMarker={searchMarker} onSearchMarkerClick={handleSearchMarkerClick} />
        </div>

        {mode === "projects" && selectedProject && (
          <ProjectDetailDrawer project={selectedProject} statuses={statuses} buildingCategories={buildingCategories} permitStatuses={permitStatuses} welcomeCallStatuses={welcomeCallStatuses} confirmationStatuses={confirmationStatuses} projectRunLookup={projectRunLookup} onClose={handleCloseDrawer} onEdit={canEditSelectedProject ? handleEdit : null} onDelete={canDeleteSelectedProject ? () => setConfirmDeleteId(selectedProject.id) : null} onRemoveFromRun={canRemoveSelectedProjectFromRun ? handleRemoveProjectFromRunById : null} readOnly={!canEditSelectedProject} commentsReadOnly={!canAttach} filesReadOnly={!canEditSelectedProject && !canAttach} canDeleteFile={(file) => canEditSelectedProject || isOwnFile(statusTabAccess, file)} routeInfo={routeInfo} onOpenRun={canSeeRuns ? handleOpenStaleRun : null} onRepairFormChanged={refreshProjects} />
        )}
        {/* Panel spinner = details fetch + OSRM route (loading contract is
            documented on the two effects above): it shows while either is in
            flight and hides only once ALL panel data is displayed. */}
        {mode === "runs" && selectedRun && (
          <RunDetailPanel run={selectedRun} runProjects={runProjects} runSegmentData={runSegmentData} onClose={handleCloseRunDetail} onEdit={canEditSelectedRun ? handleEditRun : null} onDelete={canEditSelectedRun ? () => setConfirmDeleteRunId(selectedRun.id) : null} onRemoveProject={canEditSelectedRun ? handleRemoveProjectFromRun : null} onReorderStops={canEditSelectedRun ? handleReorderStops : null} onRecalculate={handleRecalculate} recalculating={recalculating} onEditStopNote={canEditSelectedRun ? handleEditStopNote : null} routeStale={staleRouteRunIds.has(selectedRunId)} readOnly={!canEditSelectedRun} filesReadOnly={!canEditSelectedRun && !canAttach} canDeleteFile={(file) => canEditSelectedRun || isOwnFile(statusTabAccess, file)} onEditStopDate={handleEditStopDate} onEditStopInvoice={handleEditStopInvoice} onEditStopConfirmation={handleEditStopConfirmation} onEditProjectPrice={handleEditProjectPrice} isLoading={isLoadingRunDetails || runRouteLoading} runStatuses={runStatuses} onStatusChange={handleRunStatusChange} />
        )}
      </div>

      {mode === "projects" && (
        <AddProjectForm show={showAddForm} mode={editingProject ? "edit" : "add"} project={editingProject} statuses={statuses} buildingCategories={buildingCategories} permitStatuses={permitStatuses} welcomeCallStatuses={welcomeCallStatuses} confirmationStatuses={confirmationStatuses} onClose={handleCloseForm} onSaved={handleSaved} initialLocation={initialLocation} editableStatusIds={statusTabAccess ? statusTabAccess.editableProjectStatusIds || [] : null} />
      )}

      {mode === "runs" && (
        <RunForm show={showRunForm} mode={editingRun ? "edit" : "add"} run={editingRun} origins={origins} runStatuses={runStatuses} onClose={handleCloseRunForm} onSaved={handleRunSaved} editableRunStatusNames={statusTabAccess ? statusTabAccess.editableRunStatusNames || [] : null} />
      )}

      {mode === "projects" && (
        <ConfirmDeleteByName
          show={!!confirmDeleteId}
          title="Delete Project"
          itemLabel="project"
          name={selectedProject?.client_name}
          busy={busy}
          onCancel={() => setConfirmDeleteId(null)}
          onConfirm={handleDelete}
        >
          <p style={{ fontSize: "13px", color: "#1e293b", margin: "0 0 12px" }}>Delete this project? This cannot be undone.</p>
        </ConfirmDeleteByName>
      )}

      {/* Any tab: stops leave a run from the run panel, the map, the project drawer, the run form, or a cancelled or deleted run. */}
      <StopStatusPrompt
        prompt={stopPrompt}
        statuses={statuses}
        onClose={() => setStopPrompt(null)}
        onSaved={handleStopPromptSaved}
      />

      {mode === "runs" && (
        <Modal show={!!confirmAddProject} onHide={() => setConfirmAddProject(null)} title="Add to Run">
          <p style={{ fontSize: "13px", color: "#1e293b", margin: "0 0 6px" }}>
            Change {confirmAddProject?.clientName}&apos;s arrival date to the run date ({formatDisplayDate(confirmAddProject?.runDate)}, 12:00 AM)?
          </p>
          <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 16px" }}>
            Yes adds it to the run and changes the date. No adds it to the run and keeps its current date.
          </p>
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <Button variant="secondary" loading={busy} onClick={() => handleConfirmAddProject(true)}>No</Button>
            <Button variant="primary" loading={busy} onClick={() => handleConfirmAddProject(false)}>Yes</Button>
          </div>
        </Modal>
      )}

      {mode === "runs" && (
        <ConfirmDeleteByName
          show={!!confirmDeleteRunId}
          title="Delete Run"
          itemLabel="run"
          name={selectedRun?.run_name || selectedRun?.run_code}
          busy={busy}
          onCancel={() => setConfirmDeleteRunId(null)}
          onConfirm={handleDeleteRun}
        >
          <p style={{ fontSize: "13px", color: "#1e293b", margin: "0 0 12px" }}>Delete this run? This cannot be undone.</p>
        </ConfirmDeleteByName>
      )}

      <Modal show={showRouteErrorModal} onHide={() => setShowRouteErrorModal(false)} title="Unable to Calculate Route">
        <div style={{ padding: "4px 0" }}>
          <p style={{ fontSize: "13px", color: "#1e293b", margin: "0 0 12px", lineHeight: 1.5 }}>One or more locations cannot be connected using the road network.</p>
          <p style={{ fontSize: "12px", color: "#64748b", margin: "0 0 16px", lineHeight: 1.5 }}>This usually happens when the origin and one or more stops are in different countries or are otherwise unreachable by road. Please verify the selected locations.</p>
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <Button variant="secondary" onClick={() => setShowRouteErrorModal(false)}>OK</Button>
          </div>
        </div>
      </Modal>

      <Modal show={!!editingStopNote} onHide={() => setEditingStopNote(null)} title="Stop Note">
        {editingStopNote && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project</label>
              <div style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b" }}>{editingStopNote.clientName}</div>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Remarks</label>
              <textarea value={editingStopNote.notes} onChange={(e) => setEditingStopNote({ ...editingStopNote, notes: e.target.value })} style={{ width: "100%", minHeight: "80px", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "6px 8px", fontSize: "12px", resize: "vertical" }} placeholder="Add remarks for this stop..." />
            </div>
            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
              <Button variant="secondary" onClick={() => setEditingStopNote(null)}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={handleSaveStopNote}>Save</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal show={!!editingStopDate} onHide={() => setEditingStopDate(null)} title="Arrival Window">
        {editingStopDate && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project</label>
              <div style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b" }}>{editingStopDate.clientName}</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <div>
                <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Arrival From</label>
                <input
                  type="datetime-local"
                  value={editingStopDate.installStart}
                  onChange={(e) => setEditingStopDate({ ...editingStopDate, installStart: e.target.value })}
                  style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Arrival By</label>
                <input
                  type="datetime-local"
                  value={editingStopDate.installEnd}
                  onChange={(e) => setEditingStopDate({ ...editingStopDate, installEnd: e.target.value })}
                  style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
              <Button variant="secondary" onClick={() => setEditingStopDate(null)}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={handleSaveStopDate}>Save</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal show={!!editingStopInvoice} onHide={() => setEditingStopInvoice(null)} title="Invoice Number">
        {editingStopInvoice && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project</label>
              <div style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b" }}>{editingStopInvoice.clientName}</div>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Invoice #</label>
              <input
                type="text"
                value={editingStopInvoice.invoiceNumber}
                onChange={(e) => setEditingStopInvoice({ ...editingStopInvoice, invoiceNumber: e.target.value })}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                placeholder="Invoice number"
              />
            </div>
            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
              <Button variant="secondary" onClick={() => setEditingStopInvoice(null)}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={handleSaveStopInvoice}>Save</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal show={!!editingStopConfirmation} onHide={() => setEditingStopConfirmation(null)} title="Confirmation Status">
        {editingStopConfirmation && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project</label>
              <div style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b" }}>{editingStopConfirmation.clientName}</div>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Confirmation Status</label>
              <select
                value={editingStopConfirmation.confirmationStatusId}
                onChange={(e) => setEditingStopConfirmation({ ...editingStopConfirmation, confirmationStatusId: e.target.value })}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px", background: "#fff" }}
              >
                <option value="">Select...</option>
                {confirmationStatuses.filter((s) => s?.is_active !== false || String(s.id) === editingStopConfirmation.confirmationStatusId).map((s) => (
                  <option key={s.id} value={String(s.id)}>{s.status_name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
              <Button variant="secondary" onClick={() => setEditingStopConfirmation(null)}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={handleSaveStopConfirmation}>Save</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal show={!!editingProjectPrice} onHide={() => setEditingProjectPrice(null)} title="Project Price">
        {editingProjectPrice && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project</label>
              <div style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b" }}>{editingProjectPrice.clientName}</div>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Price ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={priceValue}
                onChange={(e) => setPriceValue(e.target.value)}
                placeholder="0.00"
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                autoFocus
              />
            </div>
            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
              <Button variant="secondary" onClick={() => { setEditingProjectPrice(null); setPriceValue(""); }}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={handleSaveProjectPrice}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
