"use client";

import { useState, useEffect, useMemo } from "react";
import { Button, Modal, SearchSelect, toastError, toastSuccess } from "@/shared/components/ui";
import { createProject, updateProject, loadProjectDealerOptions, setProjectDealerLink } from "../data/projectMap.actions";
import { formatProjectDescription, parseProjectDescription } from "../data/projectMap.data";
import LocationSearch from "./LocationSearch";

const MANUAL_DEALER_VALUE = "__manual_dealer__";

export default function AddProjectForm({ show, mode, project, statuses = [], buildingCategories = [], permitStatuses = [], welcomeCallStatuses = [], confirmationStatuses = [], onClose, onSaved, initialLocation = null, editableStatusIds = null }) {
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    client_name: "",
    status_id: "",
    dealer: "",
    building_category_id: "",
    // Transient description inputs — NOT real columns. Only the combined
    // `dimension` string is persisted on save. (see formatProjectDescription)
    roof_style: "",
    dimension_width: "",
    dimension_length: "",
    dimension_height: "",
    framing_gauge: "",
    permit_status_id: "",
    welcome_call_status_id: "",
    confirmation_status_id: "",
    invoice_number: "",
    project_subtotal: "",
    order_received_at: "",
    scheduled_project_start: "",
    scheduled_project_end: "",
    install_start: "",
    install_end: "",
    project_notes: "",
    formatted_address: "",
    address_line_1: "",
    city: "",
    state: "",
    state_code: "",
    postal_code: "",
    country: "",
    address_latitude: null,
    address_longitude: null,
    site_latitude: null,
    site_longitude: null,
    location_source: "geoapify",
    location_confirmed: false,
    missive_link: "",
  });

  // Separate query state for LocationSearch so it can be controlled independently
  const [locationQuery, setLocationQuery] = useState("");

  // Linked dealer (shared table psb_m_dealerlink). Kept OUT of `form` on
  // purpose: handleSave sends every `form` key to proj_t_projects, and the
  // link is not a column there.
  const [dealerOptions, setDealerOptions] = useState([]);
  const [linkedDealerId, setLinkedDealerId] = useState("");
  const [savedLinkedDealerId, setSavedLinkedDealerId] = useState("");
  const [dealerInputMode, setDealerInputMode] = useState("master");
  const [dealersLoading, setDealersLoading] = useState(false);
  const editingProjectId = project?.id ?? null;

  useEffect(() => {
    if (!show) return undefined;
    let cancelled = false;
    setDealersLoading(true);
    loadProjectDealerOptions(editingProjectId)
      .then((result) => {
        if (cancelled) return;
        const dealers = result?.dealers || [];
        const linkedId = result?.linkedDealerId || "";
        const linkedDealer = dealers.find((dealer) => dealer.value === String(linkedId));
        setDealerOptions(dealers);
        setLinkedDealerId(linkedId);
        setSavedLinkedDealerId(linkedId);
        setDealerInputMode(linkedId || !String(project?.dealer || "").trim() ? "master" : "manual");
        if (linkedId && linkedDealer?.name) {
          setForm((current) => ({ ...current, dealer: linkedDealer.name }));
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDealerOptions([]);
        setLinkedDealerId("");
        setSavedLinkedDealerId("");
        setDealerInputMode("manual");
        toastError("Unable to load the dealer list. The project can still be saved.", "Project Map");
      })
      .finally(() => {
        if (!cancelled) setDealersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [show, editingProjectId]);

  // The link is saved after the project, on its own, so a link problem never
  // blocks or loses the project itself.
  const saveDealerLink = async (projectId) => {
    try {
      await setProjectDealerLink(projectId, linkedDealerId || null);
    } catch (err) {
      toastError(`The project was saved, but the dealer link was not: ${err?.message || "unknown error"}`, "Project Map");
    }
  };

  // Setup tables remain fully loaded for administration, but project forms may
  // only assign active lookup records.
  const activeStatuses = useMemo(() => statuses.filter((item) => item?.is_active !== false), [statuses]);
  // A new project may only start in a status the user can edit (null = no
  // restriction). Editing offers every status so work can be handed on.
  const statusChoices = useMemo(
    () => (mode !== "edit" && editableStatusIds ? activeStatuses.filter((s) => editableStatusIds.includes(String(s.status_id))) : activeStatuses),
    [activeStatuses, mode, editableStatusIds]
  );
  const activeBuildingCategories = useMemo(() => buildingCategories.filter((item) => item?.is_active !== false), [buildingCategories]);
  const activePermitStatuses = useMemo(() => permitStatuses.filter((item) => item?.is_active !== false), [permitStatuses]);
  const activeWelcomeCallStatuses = useMemo(() => welcomeCallStatuses.filter((item) => item?.is_active !== false), [welcomeCallStatuses]);
  const activeConfirmationStatuses = useMemo(() => confirmationStatuses.filter((item) => item?.is_active !== false), [confirmationStatuses]);

  // Populate form when editing or when initialLocation is provided
  useEffect(() => {
    if (project) {
      // Build display address from available fields if formatted_address is missing
      const address = project.formatted_address || [project.address_line_1, project.city, project.state, project.postal_code, project.country].filter(Boolean).join(", ") || "";

      // Split the stored description string back into the editable fields.
      // NOTE: parseProjectDescription() returns { roofStyle, width, length,
      // height, framingGauge }, which does NOT match the form's field names
      // (roof_style / dimension_width / ... / framing_gauge), so we map each
      // value explicitly — never spread the result or fields go blank on edit.
      const parsed = parseProjectDescription(project.dimension);
      setForm({
        client_name: project.client_name || "",
        status_id: project.status_id ? String(project.status_id) : "",
        dealer: project.dealer || "",
        building_category_id: project.building_category_id ? String(project.building_category_id) : "",
        roof_style: parsed.roofStyle,
        dimension_width: parsed.width,
        dimension_length: parsed.length,
        dimension_height: parsed.height,
        framing_gauge: parsed.framingGauge,
        permit_status_id: project.permit_status_id ? String(project.permit_status_id) : "",
        welcome_call_status_id: project.welcome_call_status_id ? String(project.welcome_call_status_id) : "",
        confirmation_status_id: project.confirmation_status_id ? String(project.confirmation_status_id) : "",
        invoice_number: project.invoice_number || "",
        project_subtotal: project.project_subtotal != null ? String(project.project_subtotal) : "",
        order_received_at: project.order_received_at || "",
        scheduled_project_start: project.scheduled_project_start || "",
        scheduled_project_end: project.scheduled_project_end || "",
        install_start: project.install_start || "",
        install_end: project.install_end || "",
        project_notes: project.project_notes || "",
        formatted_address: address,
        address_line_1: project.address_line_1 || "",
        city: project.city || "",
        state: project.state || "",
        state_code: project.state_code || "",
        postal_code: project.postal_code || "",
        country: project.country || "",
        address_latitude: project.address_latitude,
        address_longitude: project.address_longitude,
        site_latitude: project.site_latitude,
        site_longitude: project.site_longitude,
        location_source: project.location_source || "geoapify",
        location_confirmed: Boolean(project.location_confirmed),
        missive_link: project.missive_link || "",
      });
      setLocationQuery(address);
    } else if (initialLocation) {
      // Populate from map click
      setForm({
        client_name: "",
        status_id: "",
        dealer: "",
        building_category_id: "",
        roof_style: "",
        dimension_width: "",
        dimension_length: "",
        dimension_height: "",
        framing_gauge: "",
        permit_status_id: "",
        welcome_call_status_id: "",
        confirmation_status_id: "",
        invoice_number: "",
        project_subtotal: "",
        order_received_at: "",
        scheduled_project_start: "",
        scheduled_project_end: "",
        install_start: "",
        install_end: "",
        project_notes: "",
        formatted_address: initialLocation.formatted_address || "",
        address_line_1: initialLocation.address_line_1 || "",
        city: initialLocation.city || "",
        state: initialLocation.state || "",
        state_code: initialLocation.state_code || "",
        postal_code: initialLocation.postal_code || "",
        country: initialLocation.country || "",
        address_latitude: initialLocation.address_latitude,
        address_longitude: initialLocation.address_longitude,
        site_latitude: initialLocation.site_latitude,
        site_longitude: initialLocation.site_longitude,
        location_source: "map_click",
        location_confirmed: true,
        missive_link: "",
      });
      setLocationQuery(initialLocation.formatted_address || "");
    } else {
      setForm({
        client_name: "",
        status_id: "",
        dealer: "",
        building_category_id: "",
        roof_style: "",
        dimension_width: "",
        dimension_length: "",
        dimension_height: "",
        framing_gauge: "",
        permit_status_id: "",
        welcome_call_status_id: "",
        confirmation_status_id: "",
        invoice_number: "",
        project_subtotal: "",
        order_received_at: "",
        scheduled_project_start: "",
        scheduled_project_end: "",
        install_start: "",
        install_end: "",
        project_notes: "",
        formatted_address: "",
        address_line_1: "",
        city: "",
        state: "",
        state_code: "",
        postal_code: "",
        country: "",
        address_latitude: null,
        address_longitude: null,
        site_latitude: null,
        site_longitude: null,
        location_source: "geoapify",
        location_confirmed: false,
        missive_link: "",
      });
      setLocationQuery("");
    }
  }, [project, show, initialLocation]);

  const handleChange = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
  };

  const handleLocationSelect = (location) => {
    // When the user manually selects a new address in the form,
    // both the site and address coordinates are set to the selected location.
    // (site_* = physical location, address_* = postal address - typically same for search results)
    setForm((f) => ({
      ...f,
      formatted_address: location.formatted_address || f.formatted_address,
      address_line_1: location.address_line_1 || f.address_line_1,
      city: location.city || f.city,
      state: location.state || f.state,
      state_code: location.state_code || f.state_code,
      postal_code: location.postal_code || f.postal_code,
      country: location.country || f.country,
      address_latitude: location.latitude ?? f.address_latitude,
      address_longitude: location.longitude ?? f.address_longitude,
      site_latitude: location.latitude ?? f.site_latitude,
      site_longitude: location.longitude ?? f.site_longitude,
      location_source: "geoapify",
      location_confirmed: true,
    }));
  };

  const handleSave = async () => {
    if (!form.client_name.trim()) {
      toastError("Client name is required.", "Validation");
      return;
    }

    if (!form.formatted_address || !form.address_line_1) {
      toastError("Project address is required. Please select an address from the search.", "Validation");
      return;
    }

    if (!form.status_id) {
      toastError("Project status is required.", "Validation");
      return;
    }

    // Optional; when filled it must be a web link (copied from Missive).
    if (form.missive_link.trim() && !/^https?:\/\//i.test(form.missive_link.trim())) {
      toastError("Missive email link must start with http:// or https://.", "Validation");
      return;
    }

    setBusy(true);
    try {
      // Split out the transient description inputs — they are NOT real
      // columns. Build the single combined `dimension` string via
      // formatProjectDescription() and persist only that.
      const { roof_style, dimension_width, dimension_length, dimension_height, framing_gauge, ...restForm } = form;
      const payload = {
        ...restForm,
        status_id: form.status_id ? Number(form.status_id) : null,
        project_subtotal: form.project_subtotal !== "" ? Number(form.project_subtotal) : null,
        dimension: formatProjectDescription(roof_style, dimension_width, dimension_length, dimension_height, framing_gauge),
      };

      if (mode === "edit" && project?.id) {
        await updateProject(project.id, { ...payload, updated_by: null });
        if (linkedDealerId !== savedLinkedDealerId) await saveDealerLink(project.id);
        toastSuccess("Project updated.", "Project Map");
      } else {
        const created = await createProject({ ...payload, created_by: null, updated_by: null });
        if (linkedDealerId && created?.id != null) await saveDealerLink(created.id);
        toastSuccess("Project created.", "Project Map");
      }

      onSaved?.();
      onClose?.();
    } catch (err) {
      toastError(err?.message || "Error saving project.", "Project Map");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "edit" ? "Edit Project" : "Add Project";

  return (
    <Modal show={show} onHide={onClose} title={title} size="lg">
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {/* Section 1: Customer Information */}
        <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e293b", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Customer Information</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>
                Client Name <span style={{ color: "#dc2626" }}>*</span>
              </label>
              <input
                type="text"
                value={form.client_name}
                onChange={(e) => handleChange("client_name", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                placeholder="Enter client name"
              />
            </div>
            <div className="pm-linked-dealer" style={{ gridColumn: "1 / -1" }}>
              <style>{`
                .pm-linked-dealer .psb-ui-searchselect-toggle,
                .pm-linked-dealer input { width: 100%; font-size: 12px; padding: 4px 8px; border: 1px solid #e2e8f0; border-radius: 3px; }
                .pm-linked-dealer .psb-ui-searchselect-toggle::after { display: none; }
              `}</style>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>
                Dealer
              </label>
              {dealerInputMode === "manual" ? (
                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <input
                    type="text"
                    value={form.dealer}
                    onChange={(event) => handleChange("dealer", event.target.value)}
                    disabled={busy}
                    placeholder="Enter dealer name"
                  />
                  <button type="button" onClick={() => setDealerInputMode("master")} disabled={busy}>
                    Choose Dealer Master
                  </button>
                </div>
              ) : (
                <SearchSelect
                  id="pm-linked-dealer"
                  options={[
                    ...dealerOptions,
                    { value: MANUAL_DEALER_VALUE, label: "Not listed — enter a dealer name" },
                  ]}
                  value={linkedDealerId || null}
                  onChange={(value, option) => {
                    if (String(value) === MANUAL_DEALER_VALUE) {
                      setLinkedDealerId("");
                      setDealerInputMode("manual");
                      return;
                    }
                    const nextDealerId = value == null ? "" : String(value);
                    setLinkedDealerId(nextDealerId);
                    handleChange("dealer", nextDealerId ? String(option?.name || "") : "");
                  }}
                  placeholder={dealersLoading ? "Loading dealers..." : dealerOptions.length ? "Choose a dealer" : "No Dealer Master accounts found"}
                  searchPlaceholder="Search dealers..."
                  disabled={dealersLoading || busy}
                  menuStyle={{ fontSize: 12 }}
                />
              )}
              <div style={{ fontSize: "10px", color: "#64748b", marginTop: "4px" }}>
                Choose a Dealer Master account to link its portal and use its name, or choose “Not listed” to enter a dealer name without a portal link.
              </div>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="pm-missive-link" style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>
                Missive Email Link
              </label>
              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                <input
                  id="pm-missive-link"
                  type="url"
                  value={form.missive_link}
                  onChange={(e) => handleChange("missive_link", e.target.value)}
                  style={{ flex: 1, minWidth: 0, border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                  placeholder="Paste the link to the Missive email"
                />
                {/^https?:\/\//i.test(form.missive_link.trim()) && (
                  <a href={form.missive_link.trim()} target="_blank" rel="noopener noreferrer" style={{ fontSize: "12px", whiteSpace: "nowrap" }}>
                    Open in Missive
                  </a>
                )}
              </div>
              <div style={{ fontSize: "10px", color: "#94a3b8", marginTop: "3px" }}>
                Optional. The email this project came from, so it can be opened again later.
              </div>
            </div>
          </div>
        </div>

        {/* Section 1b: Project Description */}
        <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e293b", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Project Description</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Building Category</label>
              <select
                value={form.building_category_id}
                onChange={(e) => handleChange("building_category_id", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px", background: "#fff" }}
              >
                <option value="">Select category...</option>
                {activeBuildingCategories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>{cat.building_category_name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1fr", gap: "8px" }}>
              <div>
                <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Roof Style</label>
                <input
                  type="text"
                  value={form.roof_style}
                  onChange={(e) => handleChange("roof_style", e.target.value.toUpperCase())}
                  style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                  placeholder="e.g. VERTICAL ROOF"
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Width (ft)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={form.dimension_width}
                    onChange={(e) => handleChange("dimension_width", e.target.value)}
                    style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                    placeholder="—"
                  />
                </div>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Length (ft)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={form.dimension_length}
                    onChange={(e) => handleChange("dimension_length", e.target.value)}
                    style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                    placeholder="—"
                  />
                </div>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Height (ft)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={form.dimension_height}
                    onChange={(e) => handleChange("dimension_height", e.target.value)}
                    style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                    placeholder="—"
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Framing Gauge</label>
                <input
                  type="text"
                  value={form.framing_gauge}
                  onChange={(e) => handleChange("framing_gauge", e.target.value.toUpperCase())}
                  style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                  placeholder="e.g. 14 GA"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Project Location */}
        <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e293b", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Project Location</div>
          <div>
            <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project Address <span style={{ color: "#dc2626" }}>*</span></label>
            <LocationSearch
              onSelect={handleLocationSelect}
              selectedLocation={form}
              query={locationQuery}
              onQueryChange={setLocationQuery}
            />
          </div>
        </div>

        {/* Section 3: Sales / Order Information */}
        <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e293b", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Sales / Order Information</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <div>
                <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project Subtotal ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.project_subtotal}
                  onChange={(e) => handleChange("project_subtotal", e.target.value)}
                  style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                  placeholder="0.00"
                />
              </div>
              <div>
                <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Invoice #</label>
                <input
                  type="text"
                  value={form.invoice_number}
                  onChange={(e) => handleChange("invoice_number", e.target.value)}
                  style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
                  placeholder="Invoice number"
                />
              </div>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Order Received</label>
              <input
                type="datetime-local"
                value={form.order_received_at}
                onChange={(e) => handleChange("order_received_at", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
              />
            </div>
          </div>
        </div>

        {/* Section 4: Workflow Status */}
        <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e293b", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Workflow Status</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Project Status <span style={{ color: "#dc2626" }}>*</span></label>
              <select
                value={form.status_id}
                onChange={(e) => handleChange("status_id", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px", background: "#fff" }}
              >
                <option value="">Select status...</option>
                {statusChoices.map((s) => (
                  <option key={s.status_id} value={String(s.status_id)}>{s.status_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Welcome Call Status</label>
              <select
                value={form.welcome_call_status_id}
                onChange={(e) => handleChange("welcome_call_status_id", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px", background: "#fff" }}
              >
                <option value="">Select...</option>
                {activeWelcomeCallStatuses.map((s) => (
                  <option key={s.id} value={String(s.id)}>{s.status_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Confirmation Status</label>
              <select
                value={form.confirmation_status_id}
                onChange={(e) => handleChange("confirmation_status_id", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px", background: "#fff" }}
              >
                <option value="">Select...</option>
                {activeConfirmationStatuses.map((s) => (
                  <option key={s.id} value={String(s.id)}>{s.status_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Permit Status</label>
              <select
                value={form.permit_status_id}
                onChange={(e) => handleChange("permit_status_id", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px", background: "#fff" }}
              >
                <option value="">Select...</option>
                {activePermitStatuses.map((s) => (
                  <option key={s.id} value={String(s.id)}>{s.status_name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 5: Scheduling */}
        <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e293b", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Scheduling</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Arrival From</label>
              <input
                type="datetime-local"
                value={form.install_start}
                onChange={(e) => handleChange("install_start", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
              />
            </div>
            <div>
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", display: "block", marginBottom: "3px" }}>Arrival By</label>
              <input
                type="datetime-local"
                value={form.install_end}
                onChange={(e) => handleChange("install_end", e.target.value)}
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "4px 8px", fontSize: "12px" }}
              />
            </div>
          </div>
        </div>

        {/* Section 6: Remarks */}
        <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e293b", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Remarks</div>
          <textarea
            value={form.project_notes}
            onChange={(e) => handleChange("project_notes", e.target.value)}
            style={{ width: "100%", minHeight: "80px", border: "1px solid #e2e8f0", borderRadius: "3px", padding: "6px 8px", fontSize: "12px", resize: "vertical" }}
            placeholder="Add notes..."
          />
        </div>

        <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end", marginTop: "6px" }}>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={handleSave}>
            {mode === "edit" ? "Save Changes" : "Create Project"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}