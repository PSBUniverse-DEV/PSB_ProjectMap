"use client";

import { useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button, Modal, TableZ, toastError, toastSuccess } from "@/shared/components/ui";
import { createSetupRow, updateSetupRow, deleteSetupTableRow, createLookupRow, updateLookupRow, toggleLookupRowActive, reorderLookupRows, createProjectStatus, updateProjectStatus, toggleProjectStatusActive, reorderProjectStatuses, createState, updateState, toggleStateActive, reorderStates } from "../../data/projectMap.actions";
import SetupWorkspaceLayout from "./SetupWorkspaceLayout";
import SetupSidebar from "./SetupSidebar";
import SetupToolbar from "./SetupToolbar";
import SetupFormModal from "./SetupFormModal";
import OriginAddressesGrid from "../../components/OriginAddressesGrid";
import LookupTableGrid from "../../components/LookupTableGrid";
import RoleStatusTabsGrid from "../../components/RoleStatusTabsGrid";
import ProjectMapSettingsPanel from "../../components/ProjectMapSettingsPanel";
import RunStatusCascadeGrid from "../../components/RunStatusCascadeGrid";
import AsanaImportWorkspace from "./AsanaImportWorkspace";

// ─── Table Definitions ─────────────────────────────────────────────

const TABLE_DEFS = [
  {
    key: "projectStatuses",
    label: "Project Statuses",
    pk: "status_id",
    columns: [
      { key: "status_name", label: "Status Name", sortable: true },
      { key: "status_description", label: "Description", sortable: true },
      { key: "display_color", label: "Color", sortable: false },
    ],
    fields: [
      { key: "status_name", label: "Status Name", required: true },
      { key: "status_description", label: "Description" },
      { key: "display_color", label: "Display Color", type: "color" },
    ],
  },
  {
    key: "runStatuses",
    label: "Run Statuses",
    pk: "status_id",
    columns: [
      { key: "status_name", label: "Status Name", sortable: true },
      { key: "status_description", label: "Description", sortable: true },
      { key: "display_color", label: "Color", sortable: false },
      { key: "display_order", label: "Order", sortable: true },
      { key: "is_active", label: "Active", sortable: true },
    ],
    fields: [
      { key: "status_name", label: "Status Name", required: true },
      { key: "status_description", label: "Description" },
      { key: "display_color", label: "Display Color", type: "color" },
      { key: "display_order", label: "Display Order", type: "number" },
      { key: "is_active", label: "Active", type: "boolean" },
    ],
  },
  {
    key: "originAddresses",
    label: "Origin Addresses",
    pk: "id",
    columns: [
      { key: "origin_name", label: "Origin Name", sortable: true },
      { key: "origin_code", label: "Code", sortable: true },
      { key: "city", label: "City", sortable: true },
      { key: "state", label: "State", sortable: true },
      { key: "is_default", label: "Default", sortable: true },
      { key: "is_active", label: "Active", sortable: true },
    ],
    fields: [
      { key: "origin_name", label: "Origin Name", required: true },
      { key: "formatted_address", label: "Address", required: true, type: "location" },
      { key: "is_default", label: "Is Default", type: "boolean" },
      { key: "is_active", label: "Is Active", type: "boolean" },
    ],
  },
  {
    key: "states",
    label: "States",
    pk: "id",
    columns: [
      { key: "state_name", label: "State Name", sortable: true },
      { key: "state_code", label: "Code", sortable: true },
      { key: "display_color", label: "Color", sortable: false },
      { key: "display_order", label: "Order", sortable: true },
      { key: "is_active", label: "Active", sortable: true },
    ],
    fields: [
      { key: "state_name", label: "State Name", required: true },
      { key: "state_code", label: "State Code", required: true },
      { key: "display_color", label: "Display Color", type: "color", required: true },
      { key: "display_order", label: "Display Order", type: "number" },
      { key: "is_active", label: "Is Active", type: "boolean" },
    ],
  },
  {
    key: "buildingCategories",
    label: "Building Categories",
    pk: "id",
    columns: [
      { key: "building_category_name", label: "Category Name", sortable: true },
      { key: "description", label: "Description", sortable: true },
      { key: "display_order", label: "Order", sortable: true },
      { key: "is_active", label: "Active", sortable: true },
    ],
    fields: [
      { key: "building_category_name", label: "Category Name", required: true },
      { key: "description", label: "Description" },
      { key: "display_order", label: "Display Order", type: "number" },
      { key: "is_active", label: "Is Active", type: "boolean" },
    ],
  },
  {
    key: "permitStatuses",
    label: "Permit Statuses",
    pk: "id",
    columns: [
      { key: "status_name", label: "Status Name", sortable: true },
      { key: "description", label: "Description", sortable: true },
      { key: "display_order", label: "Order", sortable: true },
      { key: "is_active", label: "Active", sortable: true },
    ],
    fields: [
      { key: "status_name", label: "Status Name", required: true },
      { key: "description", label: "Description" },
      { key: "display_order", label: "Display Order", type: "number" },
      { key: "is_active", label: "Is Active", type: "boolean" },
    ],
  },
  {
    key: "welcomeCallStatuses",
    label: "Welcome Call Statuses",
    pk: "id",
    columns: [
      { key: "status_name", label: "Status Name", sortable: true },
      { key: "description", label: "Description", sortable: true },
      { key: "display_order", label: "Order", sortable: true },
      { key: "is_active", label: "Active", sortable: true },
    ],
    fields: [
      { key: "status_name", label: "Status Name", required: true },
      { key: "description", label: "Description" },
      { key: "display_order", label: "Display Order", type: "number" },
      { key: "is_active", label: "Is Active", type: "boolean" },
    ],
  },
  {
    key: "confirmationStatuses",
    label: "Confirmation Statuses",
    pk: "id",
    columns: [
      { key: "status_name", label: "Status Name", sortable: true },
      { key: "description", label: "Description", sortable: true },
      { key: "display_order", label: "Order", sortable: true },
      { key: "is_active", label: "Active", sortable: true },
    ],
    fields: [
      { key: "status_name", label: "Status Name", required: true },
      { key: "description", label: "Description" },
      { key: "display_order", label: "Display Order", type: "number" },
      { key: "is_active", label: "Is Active", type: "boolean" },
    ],
  },
  {
    key: "paymentMethods",
    label: "Payment Methods",
    pk: "id",
    columns: [
      { key: "method_name", label: "Method Name", sortable: true },
      { key: "method_description", label: "Description", sortable: true },
    ],
    fields: [
      { key: "method_name", label: "Method Name", type: "text", required: true },
      { key: "method_description", label: "Description", type: "text" },
    ],
  },
];

// ─── Main Setup View ─────────────────────────────────────────────────────────

export default function ProjectMapSetupView({ setup = {}, roles = [], roleStatusMappings = [], roleRunStatusMappings = [], roleOptions = [], cascadeRules = [], readOnly = false }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("projectStatuses");
  const [modalMode, setModalMode] = useState(null); // "add" | "edit" | null
  const [modalRow, setModalRow] = useState(null);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [searchValue, setSearchValue] = useState("");

  const tableDef = useMemo(() => TABLE_DEFS.find((t) => t.key === activeTab), [activeTab]);

  const columns = useMemo(() => {
    if (!tableDef) return [];
    return tableDef.columns;
  }, [tableDef]);

  const fields = useMemo(() => {
    if (!tableDef) return [];
    return tableDef.fields;
  }, [tableDef]);

  const rows = useMemo(() => {
    const data = setup[activeTab];
    return Array.isArray(data) ? data : [];
  }, [setup, activeTab]);

  // Filter rows by toolbar search
  const filteredRows = useMemo(() => {
    if (!searchValue.trim()) return rows;
    const q = searchValue.toLowerCase();
    return rows.filter((row) =>
      tableDef?.columns.some((col) => {
        const val = row[col.key];
        return val != null && String(val).toLowerCase().includes(q);
      })
    );
  }, [rows, searchValue, tableDef]);

  // Sidebar table list with counts
  const sidebarTables = useMemo(
    () => [
      ...TABLE_DEFS.map((t) => ({
        key: t.key,
        label: t.label,
        count: Array.isArray(setup[t.key]) ? setup[t.key].length : 0,
      })),
      // Not a lookup table: run status → project status rules (proj_m_run_status_cascade).
      { key: "statusCascade", label: "Status Cascade", count: cascadeRules.filter((rule) => rule.project_status_id != null || rule.repair_project_status_id != null).length },
      // Not a lookup table: maps Project Map roles to the status tabs they give.
      { key: "roleTabs", label: "Role Tabs", count: roles.length },
      // Not a lookup table: Project Map settings (proj_s_settings).
      { key: "generalSettings", label: "General Settings", count: Array.isArray(setup.settings) ? setup.settings.length : 0 },
      { key: "asanaImport", label: "Asana Import", count: 0 },
    ],
    [setup, roles, cascadeRules]
  );

  // Reset search when switching tabs
  const handleTabChange = useCallback((key) => {
    setActiveTab(key);
    setSearchValue("");
  }, []);

  // ─── Modal Handlers ──────────────────────────────

  const openAdd = useCallback(() => {
    setDraft({});
    setModalRow(null);
    setModalMode("add");
  }, []);

  const openEdit = useCallback((row) => {
    const initial = {};
    tableDef.fields.forEach((f) => { initial[f.key] = row[f.key] ?? ""; });
    // For origin addresses, also populate location sub-fields for the LocationSearch
    if (tableDef.key === "originAddresses") {
      initial.formatted_address = row.formatted_address || "";
      initial.address_line_1 = row.address_line_1 || "";
      initial.city = row.city || "";
      initial.state = row.state || "";
      initial.state_code = row.state_code || "";
      initial.postal_code = row.postal_code || "";
      initial.country = row.country || "";
      initial.latitude = row.latitude ?? "";
      initial.longitude = row.longitude ?? "";
    }
    setDraft(initial);
    setModalRow(row);
    setModalMode("edit");
  }, [tableDef]);

  const closeModal = useCallback(() => {
    setModalMode(null);
    setModalRow(null);
    setDraft({});
  }, []);

  const handleDraftChange = (field, value) => {
    setDraft((d) => ({ ...d, [field]: value }));
  };

  const handleSave = useCallback(async () => {
    if (!tableDef) return;

    console.log("[ProjectMapSetupView] handleSave called");
    console.log("[ProjectMapSetupView] draft:", JSON.stringify(draft));
    console.log("[ProjectMapSetupView] fields:", JSON.stringify(tableDef.fields));

    // Validate required fields
    for (const f of tableDef.fields) {
      const val = draft[f.key];
      console.log(`[ProjectMapSetupView] Validating ${f.key}:`, val, "trimmed:", String(val ?? "").trim());
      if (f.required && !String(val ?? "").trim()) {
        toastError(`${f.label} is required.`, "Validation");
        return;
      }
    }

    setBusy(true);
    try {
      const payload = {};
      tableDef.fields.forEach((f) => {
        const val = draft[f.key];
        if (f.type === "boolean") {
          payload[f.key] = val === true || val === "true" || val === "1";
        } else if (f.type === "number") {
          payload[f.key] = val === "" || val == null ? null : Number(val);
        } else if (f.type === "select") {
          payload[f.key] = val === "" || val == null ? null : Number(val);
        } else if (f.type === "location") {
          // Location sub-fields are stored separately in draft
          // Include them in the payload for the database
          payload.formatted_address = draft.formatted_address || "";
          payload.address_line_1 = draft.address_line_1 || "";
          payload.city = draft.city || "";
          payload.state = draft.state || "";
          payload.state_code = draft.state_code || "";
          payload.postal_code = draft.postal_code || "";
          payload.country = draft.country || "";
          payload.latitude = draft.latitude != null ? Number(draft.latitude) : null;
          payload.longitude = draft.longitude != null ? Number(draft.longitude) : null;
        } else {
          payload[f.key] = String(val ?? "").trim();
        }
      });
      console.log("[ProjectMapSetupView] payload:", JSON.stringify(payload));

      if (modalMode === "add") {
        await createSetupRow(activeTab, payload);
        toastSuccess("Row added.", tableDef.label);
      } else {
        const rowId = modalRow[tableDef.pk];
        await updateSetupRow(activeTab, rowId, payload);
        toastSuccess("Row updated.", tableDef.label);
      }

      closeModal();
      router.refresh();
    } catch (err) {
      toastError(err?.message || "Error saving.", tableDef.label);
    } finally {
      setBusy(false);
    }
  }, [tableDef, draft, modalMode, modalRow, activeTab, closeModal, router]);

  const handleDelete = useCallback(async () => {
    if (!confirmDelete || !tableDef) return;
    setBusy(true);
    try {
      const rowId = confirmDelete[tableDef.pk];
      await deleteSetupTableRow(activeTab, rowId);
      toastSuccess("Row deleted.", tableDef.label);
      setConfirmDelete(null);
      router.refresh();
    } catch (err) {
      toastError(err?.message || "Error deleting.", tableDef.label);
    } finally {
      setBusy(false);
    }
  }, [confirmDelete, tableDef, activeTab, router]);

  // ─── Render ────────────────────────────────────────────────

  const actions = useMemo(() => [
    {
      key: "edit",
      label: "Edit",
      icon: "pen",
      type: "primary",
      onClick: (row) => openEdit(row),
    },
    {
      key: "delete",
      label: "Delete",
      icon: "trash",
      type: "danger",
      onClick: (row) => setConfirmDelete(row),
    },
  ], [openEdit]);

  const singularName = tableDef?.label?.replace(/s$/, "") || "Item";

  // ─── Custom Tab Components ────────────────────────────────
  const isCustomTab = ["projectStatuses", "originAddresses", "states", "buildingCategories", "permitStatuses", "welcomeCallStatuses", "confirmationStatuses", "runStatuses", "paymentMethods", "roleTabs", "generalSettings", "statusCascade", "asanaImport"].includes(activeTab);

  // "Finished" column for project and run statuses (proj_s_*_status.is_finished).
  const finishedColumn = {
    key: "is_finished",
    label: "Finished",
    sortable: true,
    width: 110,
    render: (row) => (row.is_finished === true
      ? <span className="ltg-status-badge ltg-status-badge--active">Finished</span>
      : <span className="ltg-description">--</span>),
  };

  // "System key" for project and run statuses: the fixed code the app uses to
  // find a status whatever it is named. Typed when the status is added (or while
  // it has none); read-only after that, also on the server (resolveNewSystemKey).
  const systemKeyColumn = {
    key: "system_key",
    label: "System key",
    sortable: true,
    width: 170,
    render: (row) => (row.system_key
      ? <code style={{ fontSize: "11px", color: "#334155" }}>{row.system_key}</code>
      : <span className="ltg-description">--</span>),
  };
  const systemKeyField = {
    key: "system_key",
    label: "System key",
    maxLength: 50,
    lockedOnceSet: true,
    help: "Optional. Lowercase letters, numbers and _ only (for example on_hold). Can be set once and not changed later. A status with a system key cannot be deleted, only switched off.",
  };

  // Lookup table configs
  const lookupTableConfigs = {
    buildingCategories: {
      title: "Building Categories",
      singularName: "Building Category",
      nameField: "building_category_name",
      nameLabel: "Category Name",
      descField: "description",
      descLabel: "Description",
      searchFields: "building_category_name,description",
      hasColor: false,
    },
    permitStatuses: {
      title: "Permit Statuses",
      singularName: "Permit Status",
      nameField: "status_name",
      nameLabel: "Status Name",
      descField: "description",
      descLabel: "Description",
      searchFields: "status_name,description",
      hasColor: false,
    },
    welcomeCallStatuses: {
      title: "Welcome Call Statuses",
      singularName: "Welcome Call Status",
      nameField: "status_name",
      nameLabel: "Status Name",
      descField: "description",
      descLabel: "Description",
      searchFields: "status_name,description",
      hasColor: false,
    },
    confirmationStatuses: {
      title: "Confirmation Statuses",
      singularName: "Confirmation Status",
      nameField: "status_name",
      nameLabel: "Status Name",
      descField: "description",
      descLabel: "Description",
      searchFields: "status_name,description",
      hasColor: false,
    },
    projectStatuses: {
      title: "Project Statuses",
      singularName: "Project Status",
      nameField: "status_name",
      nameLabel: "Status Name",
      descField: "status_description",
      descLabel: "Description",
      searchFields: "status_name,status_description,display_color,system_key",
      hasColor: true,
      idField: "status_id",
      extraFields: [
        {
          key: "is_finished",
          label: "Finished",
          type: "boolean",
          defaultValue: false,
          help: "Tick for statuses that mean the job is done or past installation. These stop the History time clock, get no age flag and never show in the bell.",
        },
        systemKeyField,
      ],
      extraColumns: [finishedColumn, systemKeyColumn],
    },
    states: {
      title: "States",
      singularName: "State",
      nameField: "state_name",
      nameLabel: "State Name",
      searchFields: "state_name,state_code,display_color",
      hasColor: true,
      extraFields: [
        { key: "state_code", label: "State Code", required: true, maxLength: 10 },
      ],
      extraColumns: [
        {
          key: "state_code",
          label: "State Code",
          sortable: true,
          width: 110,
          render: (row) => <span className="ltg-name">{row.state_code || "--"}</span>,
        },
      ],
    },
    runStatuses: {
      title: "Run Statuses",
      singularName: "Run Status",
      nameField: "status_name",
      nameLabel: "Status Name",
      descField: "status_description",
      descLabel: "Description",
      searchFields: "status_name,status_description,system_key",
      hasColor: true,
      idField: "status_id",
      extraFields: [
        {
          key: "is_finished",
          label: "Finished",
          type: "boolean",
          defaultValue: false,
          help: "Tick for statuses that end a run. These stop the History time clock, never show in the bell, and count as finished on the Run Calendar and Run Master List.",
        },
        systemKeyField,
      ],
      extraColumns: [finishedColumn, systemKeyColumn],
    },
    paymentMethods: {
      title: "Payment Methods",
      singularName: "Payment Method",
      nameField: "method_name",
      nameLabel: "Method Name",
      descField: "method_description",
      descLabel: "Description",
      searchFields: "method_name,method_description",
      hasColor: false,
    },
  };

  const getLookupActions = (tableKey) => tableKey === "projectStatuses"
    ? {
        onCreate: createProjectStatus,
        onUpdate: updateProjectStatus,
        onToggle: toggleProjectStatusActive,
        onReorder: reorderProjectStatuses,
        onDelete: (id) => deleteSetupTableRow(tableKey, id),
      }
    : tableKey === "states"
    ? {
        onCreate: createState,
        onUpdate: updateState,
        onToggle: toggleStateActive,
        onReorder: reorderStates,
        onDelete: (id) => deleteSetupTableRow(tableKey, id),
      }
    : {
        onCreate: (payload) => createLookupRow(tableKey, payload),
        onUpdate: (id, payload) => updateLookupRow(tableKey, id, payload),
        onToggle: (id, isActive) => toggleLookupRowActive(tableKey, id, isActive),
        onReorder: (updates) => reorderLookupRows(tableKey, updates),
        onDelete: (id) => deleteSetupTableRow(tableKey, id),
      };

  return (
    <div className="setup-workspace-root">
      <SetupWorkspaceLayout
        sidebar={
          <SetupSidebar
            tables={sidebarTables}
            activeKey={activeTab}
            onSelect={handleTabChange}
          />
        }
        toolbar={
          !isCustomTab && (
            <SetupToolbar
              tableName={tableDef?.label || ""}
              recordCount={rows.length}
              searchValue={searchValue}
              onSearchChange={(v) => { setSearchValue(v); }}
              onAdd={openAdd}
              addLabel={`Add ${singularName}`}
            />
          )
        }
      >
        {activeTab === "statusCascade" ? (
          <RunStatusCascadeGrid runStatuses={setup.runStatuses || []} projectStatuses={setup.projectStatuses || []} rules={cascadeRules} readOnly={readOnly} />
        ) : activeTab === "asanaImport" ? (
          <AsanaImportWorkspace setup={setup} />
        ) : activeTab === "generalSettings" ? (
          <ProjectMapSettingsPanel settings={setup.settings || []} readOnly={readOnly} />
        ) : activeTab === "roleTabs" ? (
          <RoleStatusTabsGrid roles={roles} statuses={setup.projectStatuses || []} mappings={roleStatusMappings} runStatuses={setup.runStatuses || []} runMappings={roleRunStatusMappings} roleOptions={roleOptions} readOnly={readOnly} />
        ) : activeTab === "originAddresses" ? (
          <OriginAddressesGrid data={setup.originAddresses || []} states={setup.states || []} readOnly={readOnly} />
        ) : ["projectStatuses", "states", "buildingCategories", "permitStatuses", "welcomeCallStatuses", "confirmationStatuses", "runStatuses", "paymentMethods"].includes(activeTab) ? (
          <LookupTableGrid
            tableKey={activeTab}
            data={setup[activeTab] || []}
            config={lookupTableConfigs[activeTab]}
            {...getLookupActions(activeTab)}
            readOnly={readOnly}
          />
        ) : (
          tableDef && (
            <div className="setup-grid-wrap">
              <TableZ
                data={filteredRows}
                columns={columns}
                rowIdKey={tableDef.pk}
                actions={actions}
                hideSearch
                emptyMessage={`No ${tableDef.label.toLowerCase()} found.`}
              />
            </div>
          )
        )}
      </SetupWorkspaceLayout>

      {/* Add / Edit Modal (for generic tables only) */}
      {!isCustomTab && (
        <SetupFormModal
          show={!!modalMode}
          mode={modalMode}
          tableName={singularName}
          fields={fields}
          draft={draft}
          busy={busy}
          onDraftChange={handleDraftChange}
          onSave={handleSave}
          onClose={closeModal}
        />
      )}

      {/* Delete Confirmation (for generic tables only) */}
      {!isCustomTab && (
        <Modal show={!!confirmDelete} onHide={() => setConfirmDelete(null)} title="Confirm Delete">
          <p className="setup-delete-msg">Delete this row? This cannot be undone.</p>
          <div className="setup-delete-actions">
            <Button variant="secondary" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={handleDelete}>Delete</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}