"use client";

import { useMemo, useRef, useState } from "react";
import { forwardGeocode } from "../../utils/geocoding";
import { parseAsanaCsv, parseImportDate } from "../../utils/asanaCsv";
import { importAsanaProjects } from "../../data/projectMap.actions";

const DESTINATIONS = [
  ["skip", "Skip (confirm below)"],
  ["asana_task_id", "Persistent Asana source ID"],
  ["client_name", "Client Name"],
  ["address", "Verified address search input"],
  ["status_id", "Project status ID"],
  ["dealer", "Dealer"],
  ["project_subtotal", "Project subtotal"],
  ["invoice_number", "Invoice number"],
  ["project_notes", "Project notes / preserve source detail"],
  ["building_category_id", "Building category ID"],
  ["welcome_call_status_id", "Welcome-call status ID"],
  ["permit_status_id", "Permit status ID"],
  ["state", "Project state"],
  ["order_received_at", "Order received date"],
  ["scheduled_project_start", "Scheduled project start"],
  ["scheduled_project_end", "Scheduled project end"],
  ["install_start", "Install start date"],
  ["install_end", "Install end date"],
];

const CATEGORICAL_DESTINATIONS = new Set([
  "status_id",
  "building_category_id",
  "welcome_call_status_id",
  "permit_status_id",
  "state",
]);

const BLANK_VALUE_MAPPING = "__PSB_LEAVE_BLANK__";

const SUGGESTIONS = {
  "Task ID": "asana_task_id",
  Name: "client_name",
  "Building Address": "address",
  "Section/Column": "status_id",
  Dealer: "dealer",
  "Order Subtotal $": "project_subtotal",
  "Invoice #": "invoice_number",
  Notes: "project_notes",
  "Building Category": "building_category_id",
  "Welcome Call": "welcome_call_status_id",
  "Permit Status": "permit_status_id",
  State: "state",
  "Order Received:": "order_received_at",
  "Start Date": "scheduled_project_start",
  "Due Date": "scheduled_project_end",
  "Completed At": "install_end",
  "Created At": "skip",
  "Last Modified": "skip",
  Assignee: "project_notes",
  "Assignee Email": "project_notes",
  Projects: "project_notes",
  Tags: "project_notes",
  "Blocked By (Dependencies)": "project_notes",
  "Blocking (Dependencies)": "project_notes",
  "Added to Map": "skip",
  "Custom Accs. - NEED ORDERED ASAP!!": "project_notes",
};

function distinctValues(rows, header) {
  const counts = new Map();
  rows.forEach((row) => {
    const value = String(row[header] || "").trim();
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function isValidAmount(value) {
  if (!String(value ?? "").trim()) return true;
  return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value).trim().replace(/[$,\s]/g, ""));
}

export default function AsanaImportWorkspace({ setup = {} }) {
  const [stage, setStage] = useState("upload");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [headers, setHeaders] = useState([]);
  const [allRows, setAllRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [valueMappings, setValueMappings] = useState({});
  const [mappingConfirmed, setMappingConfirmed] = useState(false);
  const [rowPage, setRowPage] = useState(0);
  const [geocoding, setGeocoding] = useState(false);
  const [geocodeProgress, setGeocodeProgress] = useState({ done: 0, total: 0 });
  const [rows, setRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const cancelRef = useRef(false);

  const candidates = useMemo(
    () => allRows.filter((row) => !String(row["Parent task"] || "").trim() && String(row["Section/Column"] || "").trim()),
    [allRows]
  );

  const onFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      setError("Please select a .csv file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseAsanaCsv(String(reader.result || ""));
        setHeaders(parsed.headers);
        setAllRows(parsed.data);
        setFileName(file.name);
        setError("");
        const initial = {};
        parsed.headers.forEach((header) => {
          initial[header] = Object.prototype.hasOwnProperty.call(SUGGESTIONS, header) ? SUGGESTIONS[header] : "skip";
        });
        setMapping(initial);
        setValueMappings({});
        setMappingConfirmed(false);
        setRows([]);
        setImportResult(null);
        setStage("mapping");
      } catch (err) {
        setError(err?.message || "Unable to parse the CSV.");
      }
    };
    reader.readAsText(file, "UTF-8");
  };

  const removeFile = () => {
    setFileName("");
    setHeaders([]);
    setAllRows([]);
    setMapping({});
    setValueMappings({});
    setRows([]);
    setImportResult(null);
    setError("");
    setStage("upload");
  };

  const buildRows = () => {
    const headerFor = (destination) => headers.find((header) => mapping[header] === destination);
    const sourceIdHeader = headerFor("asana_task_id");
    const nameHeader = headerFor("client_name");
    const addressHeader = headerFor("address");
    const statusHeader = headerFor("status_id");
    const dealerHeader = headerFor("dealer");
    const subtotalHeader = headerFor("project_subtotal");
    const invoiceHeader = headerFor("invoice_number");
    const notesHeader = headerFor("project_notes");
    const categoryHeader = headerFor("building_category_id");
    const welcomeHeader = headerFor("welcome_call_status_id");
    const permitHeader = headerFor("permit_status_id");
    const stateHeader = headerFor("state");
    const mappedValue = (header, rawValue) => {
      const value = String(rawValue ?? "").trim();
      const selected = valueMappings[`${header}:${value}`];
      return selected === BLANK_VALUE_MAPPING ? null : selected || null;
    };

    return candidates.map((source, index) => {
      const taskId = sourceIdHeader ? String(source[sourceIdHeader] || "").trim() : "";
      const payload = {
        asana_task_id: taskId,
        client_name: nameHeader ? String(source[nameHeader] || "").trim() : "",
      };
      if (statusHeader) payload.status_id = mappedValue(statusHeader, source[statusHeader]);
      if (dealerHeader) payload.dealer = String(source[dealerHeader] || "").trim() || null;
      if (subtotalHeader) payload.project_subtotal = isValidAmount(source[subtotalHeader]) && String(source[subtotalHeader] || "").trim()
        ? Number(String(source[subtotalHeader]).replace(/[$,\s]/g, ""))
        : null;
      if (invoiceHeader) payload.invoice_number = String(source[invoiceHeader] || "").trim() || null;
      if (categoryHeader) payload.building_category_id = mappedValue(categoryHeader, source[categoryHeader]);
      if (welcomeHeader) payload.welcome_call_status_id = mappedValue(welcomeHeader, source[welcomeHeader]);
      if (permitHeader) payload.permit_status_id = mappedValue(permitHeader, source[permitHeader]);
      if (stateHeader) payload.state = mappedValue(stateHeader, source[stateHeader]) || String(source[stateHeader] || "").trim() || null;

      const extraNotes = [];
      headers.forEach((header) => {
        const destination = mapping[header];
        if (destination === "project_notes" && notesHeader !== header) {
          const value = String(source[header] || "").trim();
          if (value) extraNotes.push(`${header}: ${value}`);
        }
        if (destination?.endsWith("_at") || ["scheduled_project_start", "scheduled_project_end", "install_start", "install_end"].includes(destination)) {
          const parsed = parseImportDate(source[header]);
          if (parsed) payload[destination] = parsed;
          else if (String(source[header] || "").trim()) payload[`${destination}_invalid`] = String(source[header]).trim();
        }
      });
      if (notesHeader) extraNotes.unshift(String(source[notesHeader] || "").trim());
      payload.project_notes = extraNotes.filter(Boolean).join("\n\n") || null;

      const legacyMatches = (setup.projects || []).filter((project) => {
        const sameName = payload.client_name && project.client_name && payload.client_name.toLowerCase() === String(project.client_name).toLowerCase();
        const sameAddress = String(source[addressHeader] || "").trim() && (
          String(project.formatted_address || "").toLowerCase() === String(source[addressHeader]).trim().toLowerCase()
        );
        return sameName || sameAddress;
      });

      return {
        key: taskId || `csv-${source._csvRow || index + 2}`,
        csvRow: source._csvRow,
        taskId,
        source,
        csvState: stateHeader ? String(source[stateHeader] || "").trim() : "",
        addressQuery: addressHeader ? String(source[addressHeader] || "").trim() : "",
        addressCandidates: [],
        selectedAddress: null,
        addressStatus: "",
        addressError: "",
        addressCorrected: "",
        stateConflictResolved: false,
        addedToMap: String(source["Added to Map"] || "").trim(),
        possibleExisting: legacyMatches,
        included: !legacyMatches.length,
        payload,
        reasons: [],
      };
    });
  };

  const unmappedHeaders = headers.filter((header) => !mapping[header] || mapping[header] === "skip");
  const categoricalHeaders = headers.filter((header) => CATEGORICAL_DESTINATIONS.has(mapping[header]));

  const advanceToReview = () => {
    if (!mappingConfirmed) {
      setError("Confirm that unmapped columns have been reviewed.");
      return;
    }
    const requiredMappings = [
      [headers.find((header) => mapping[header] === "asana_task_id"), "Task ID"],
      [headers.find((header) => mapping[header] === "client_name"), "Client Name"],
      [headers.find((header) => mapping[header] === "address"), "Building Address"],
      [headers.find((header) => mapping[header] === "status_id"), "Project status"],
    ];
    const missing = requiredMappings.filter(([header]) => !header).map(([, label]) => label);
    if (missing.length) {
      setError(`Required mappings are missing: ${missing.join(", ")}.`);
      return;
    }

    for (const header of categoricalHeaders) {
      for (const [value] of distinctValues(candidates, header)) {
        const key = `${header}:${value}`;
        const hasSelection = Object.prototype.hasOwnProperty.call(valueMappings, key);
        const selected = valueMappings[key];
        const validSelection = value === ""
          ? selected === BLANK_VALUE_MAPPING
          : Boolean(selected) && selected !== BLANK_VALUE_MAPPING;
        if (!hasSelection || !validSelection) {
          setError(`Review every value in "${header}", including "${value || "(blank)"}".`);
          return;
        }
      }
    }
    setError("");
    setRows(buildRows());
    setStage("review");
  };

  const resolveAddresses = async () => {
    cancelRef.current = false;
    setGeocoding(true);
    const selectedRows = rows.filter((row) =>
      row.included && String(row.addressCorrected || row.addressQuery || "").trim()
    );
    setGeocodeProgress({ done: 0, total: selectedRows.length });
    for (let i = 0; i < selectedRows.length; i += 1) {
      if (cancelRef.current) break;
      const row = selectedRows[i];
      try {
        const query = String(row.addressCorrected || row.addressQuery || "").trim();
        const candidatesFound = await forwardGeocode(query, 10, { throwOnError: true });
        setRows((current) => current.map((item) => item.key === row.key
          ? {
              ...item,
              addressCandidates: candidatesFound,
              addressStatus: candidatesFound.length ? "choose" : "no-result",
              addressError: "",
              selectedAddress: null,
            }
          : item));
      } catch (err) {
        setRows((current) => current.map((item) => item.key === row.key
          ? {
              ...item,
              addressCandidates: [],
              addressStatus: "api-error",
              addressError: err?.message || "Geoapify request failed.",
              selectedAddress: null,
            }
          : item));
      }
      setGeocodeProgress({ done: i + 1, total: selectedRows.length });
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    setGeocoding(false);
  };

  const selectAddress = (rowKey, result) => {
    setRows((current) => current.map((row) => {
      if (row.key !== rowKey) return row;
      const csvState = row.payload.state || "";
      const conflict = csvState && result.state_code && csvState.toLowerCase() !== result.state_code.toLowerCase()
        && csvState.toLowerCase() !== String(result.state || "").toLowerCase();
      return {
        ...row,
        selectedAddress: result,
        addressStatus: "confirmed",
        addressError: "",
        stateConflictResolved: !conflict,
        payload: {
          ...row.payload,
          formatted_address: result.formatted_address,
          address_line_1: result.address_line_1,
          city: result.city,
          state: result.state,
          state_code: result.state_code,
          postal_code: result.postcode || result.postal_code,
          country: result.country,
          address_latitude: result.latitude,
          address_longitude: result.longitude,
          site_latitude: result.latitude,
          site_longitude: result.longitude,
          location_source: "geoapify",
          location_confirmed: true,
        },
      };
    }));
  };

  const updateIncluded = (rowKey, included) => {
    setRows((current) => current.map((row) => row.key === rowKey ? { ...row, included } : row));
  };

  const updateAddressQuery = (rowKey, address) => {
    setRows((current) => current.map((row) => row.key === rowKey
      ? {
          ...row,
          addressCorrected: address,
          addressError: "",
          addressCandidates: [],
          addressStatus: "",
          selectedAddress: null,
          stateConflictResolved: false,
          payload: {
            ...row.payload,
            formatted_address: null,
            location_confirmed: false,
          },
        }
      : row));
  };

  const importRows = async () => {
    const payloadRows = rows.filter((row) => row.included).map((row) => {
      const reasons = [];
      if (!row.taskId) reasons.push("Missing Asana Task ID.");
      if (!row.payload.client_name) reasons.push("Missing client name.");
      if (!row.payload.status_id) reasons.push("Missing or unmapped project status.");
      if (!row.location_confirmed && !row.payload.location_confirmed) reasons.push("Address is not confirmed.");
      if (!row.payload.location_confirmed) reasons.push("Address is not confirmed.");
      if (row.selectedAddress && row.payload.state && row.stateConflictResolved === false) reasons.push("Resolve the CSV state / confirmed address conflict.");
      if (row.payload.project_subtotal_invalid != null) reasons.push("Invalid subtotal.");
      [
        "order_received_at",
        "scheduled_project_start",
        "scheduled_project_end",
        "install_start",
        "install_end",
      ].forEach((field) => {
        if (row.payload[`${field}_invalid`] != null) {
          reasons.push(`Invalid ${field.replace(/_/g, " ")}: ${row.payload[`${field}_invalid`]}`);
        }
      });
      return { rowKey: row.key, csvRow: row.csvRow, payload: row.payload, reasons };
    }).filter((item) => item.reasons.length || item.payload);

    const validRows = payloadRows.filter((item) => item.reasons.length === 0);
    const selectedCount = validRows.length;
    const unresolved = payloadRows.filter((item) => item.reasons.length).length;
    const possibleLegacy = rows.filter((row) => row.included && row.possibleExisting.length).length;
    if (!selectedCount) {
      setError("There are no valid selected rows to import.");
      return;
    }
    if (!window.confirm(`Import ${selectedCount} project(s)?\nUnresolved/excluded: ${unresolved + rows.filter((row) => !row.included).length}\nPossible legacy duplicates: ${possibleLegacy}`)) return;

    setImporting(true);
    setError("");
    try {
      const result = await importAsanaProjects(validRows.map(({ rowKey, csvRow, payload }) => ({ rowKey, csvRow, payload })));
      setImportResult(result);
    } catch (err) {
      setError(err?.message || "Import failed.");
    } finally {
      setImporting(false);
    }
  };

  const counts = useMemo(() => {
    let valid = 0;
    let incomplete = 0;
    let duplicate = 0;
    let possibleExisting = 0;
    let geocodingErrors = 0;
    rows.forEach((row) => {
      if (row.possibleExisting.length) possibleExisting += 1;
      if (row.addressStatus === "no-result" || row.addressStatus === "api-error") geocodingErrors += 1;
      const hasInvalidDate = [
        "order_received_at",
        "scheduled_project_start",
        "scheduled_project_end",
        "install_start",
        "install_end",
      ].some((field) => row.payload[`${field}_invalid`] != null);
      const isIncomplete = !row.payload.client_name || !row.payload.status_id || !row.payload.location_confirmed || !row.taskId
        || (row.selectedAddress && row.payload.state && row.stateConflictResolved === false)
        || hasInvalidDate;
      if (isIncomplete) incomplete += 1;
      else if (row.included) valid += 1;
      if (row.possibleExisting.length) duplicate += 1;
    });
    return { valid, incomplete, duplicate, possibleExisting, geocodingErrors };
  }, [rows]);

  const pageSize = 25;
  const pageRows = rows.slice(rowPage * pageSize, (rowPage * pageSize) + pageSize);

  return (
    <div className="asana-import">
      <div className="asana-import__tabs">
        {[
          ["upload", "1. Upload CSV"],
          ["mapping", "2. Map fields"],
          ["review", "3. Resolve & review"],
          ["confirm", "4. Confirm & import"],
        ].map(([key, label]) => (
          <button key={key} type="button" className={stage === key ? "active" : ""} onClick={() => setStage(key)} disabled={!fileName || (key === "review" && !rows.length) || (key === "confirm" && !rows.length)}>
            {label}
          </button>
        ))}
      </div>

      {error && <div className="asana-import__error">{error}</div>}

      {stage === "upload" && (
        <div className="asana-import__upload">
          <h2>Upload Asana CSV</h2>
          <p>Only top-level tasks with a Section/Column status will be candidate projects. Subtasks are excluded.</p>
          {!fileName ? (
            <label className="asana-import__file">
              <input type="file" accept=".csv,text/csv" onChange={onFile} />
              Choose CSV
            </label>
          ) : (
            <div className="asana-import__selected">
              <strong>{fileName}</strong>
              <button type="button" onClick={() => setStage("mapping")}>Continue</button>
              <button type="button" onClick={removeFile}>Remove</button>
            </div>
          )}
        </div>
      )}

      {stage === "mapping" && (
        <div className="asana-import__mapping">
          <div className="asana-import__summary">
            <strong>{candidates.length}</strong> candidate project rows
            <span>{allRows.length - candidates.length} subtasks or unassigned rows excluded</span>
          </div>

          <h3>Field mappings</h3>
          <div className="asana-import__mapping-grid">
            {headers.map((header) => (
              <div className="asana-import__mapping-row" key={header}>
                <div>
                  <strong>{header}</strong>
                  <span>{candidates.slice(0, 2).map((row) => row[header]).filter(Boolean).join(" · ").slice(0, 140) || "(blank)"}</span>
                </div>
                <select value={mapping[header] || "skip"} onChange={(event) => setMapping((current) => ({ ...current, [header]: event.target.value }))}>
                  {DESTINATIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </div>
            ))}
          </div>

          {categoricalHeaders.map((header) => (
            <div className="asana-import__values" key={header}>
              <h3>Map values: {header}</h3>
              {distinctValues(candidates, header).map(([value, count]) => {
                const key = `${header}:${value}`;
                const destination = mapping[header];
                let placeholder = "Choose a value";
                let options = [];

                if (destination === "status_id") {
                  placeholder = "Choose project status";
                  options = (setup.projectStatuses || [])
                    .filter((item) => item.is_active !== false)
                    .map((item) => [item.status_id, item.status_name]);
                } else if (destination === "building_category_id") {
                  placeholder = "Choose building category";
                  options = (setup.buildingCategories || [])
                    .filter((item) => item.is_active !== false)
                    .map((item) => [item.id, item.building_category_name]);
                } else if (destination === "welcome_call_status_id") {
                  placeholder = "Choose welcome-call status";
                  options = (setup.welcomeCallStatuses || [])
                    .filter((item) => item.is_active !== false)
                    .map((item) => [item.id, item.status_name]);
                } else if (destination === "permit_status_id") {
                  placeholder = "Choose permit status";
                  options = (setup.permitStatuses || [])
                    .filter((item) => item.is_active !== false)
                    .map((item) => [item.id, item.status_name]);
                } else if (destination === "state") {
                  placeholder = "Choose Project Map state";
                  options = (setup.states || [])
                    .filter((item) => item.is_active !== false)
                    .map((item) => [item.state_code || item.state_name, item.state_name || item.state_code]);
                }

                return (
                  <div className="asana-import__value-row" key={key}>
                    <span><strong>{value || "(blank)"}</strong> ({count} rows)</span>
                    <select
                      value={valueMappings[key] || ""}
                      onChange={(event) => setValueMappings((current) => ({ ...current, [key]: event.target.value }))}
                    >
                      <option value="">{placeholder}</option>
                      {value === "" && <option value={BLANK_VALUE_MAPPING}>Leave destination blank</option>}
                      {options.map(([optionValue, label]) => (
                        <option value={optionValue} key={optionValue}>{label}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          ))}

          <label className="asana-import__confirm-check">
            <input type="checkbox" checked={mappingConfirmed} onChange={(event) => setMappingConfirmed(event.target.checked)} />
            I reviewed the field mappings and confirmed {unmappedHeaders.length} skipped column(s) or destination mappings.
          </label>
          <div className="asana-import__actions">
            <button type="button" onClick={advanceToReview}>Continue to review</button>
          </div>
        </div>
      )}

      {stage === "review" && (
        <div className="asana-import__review">
          <div className="asana-import__counts">
            <span>Valid {counts.valid}</span>
            <span>Incomplete {counts.incomplete}</span>
            <span>Duplicate/possible {counts.duplicate}</span>
            <span>Geocoding errors {counts.geocodingErrors}</span>
          </div>

          <div className="asana-import__geocode">
            <button type="button" onClick={resolveAddresses} disabled={geocoding}>Resolve selected addresses with Geoapify</button>
            {geocoding && (
              <>
                <span>Resolving {geocodeProgress.done}/{geocodeProgress.total}</span>
                <button type="button" onClick={() => { cancelRef.current = true; }}>Stop</button>
              </>
            )}
          </div>

          <div className="asana-import__table-wrap">
            <table className="asana-import__table">
              <thead><tr><th>Include</th><th>CSV row</th><th>Asana ID</th><th>Client</th><th>Status/address</th><th>Review</th></tr></thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.key}>
                    <td><input type="checkbox" checked={row.included} onChange={(event) => updateIncluded(row.key, event.target.checked)} /></td>
                    <td>{row.csvRow}</td>
                    <td>{row.taskId || "Missing"}</td>
                    <td>{row.payload.client_name || "Missing"}</td>
                    <td>
                      <input
                        value={row.addressCorrected || row.addressQuery}
                        onChange={(event) => updateAddressQuery(row.key, event.target.value)}
                        aria-label={`Address correction for CSV row ${row.csvRow}`}
                        placeholder="Correct address and retry"
                        style={{ width: "100%", marginBottom: "5px", boxSizing: "border-box" }}
                      />
                      <div>{row.addressQuery || "Missing address"}</div>
                      {row.addressCandidates.map((candidate, index) => (
                        <button
                          type="button"
                          className={row.selectedAddress === candidate ? "selected" : ""}
                          key={`${candidate.latitude}-${candidate.longitude}-${index}`}
                          onClick={() => selectAddress(row.key, candidate)}
                        >
                          {candidate.formatted_address || candidate.address_line_1}
                        </button>
                      ))}
                      {row.addressStatus === "no-result" && <span className="warning">No Geoapify result</span>}
                      {row.addressStatus === "api-error" && <span className="warning">{row.addressError || "Geoapify request failed."}</span>}
                      {row.selectedAddress && row.payload.state && row.stateConflictResolved === false && (
                        <div className="warning">
                          State conflict: CSV “{row.csvState || ""}” vs “{row.selectedAddress.state || row.selectedAddress.state_code}”
                          <button type="button" onClick={() => setRows((current) => current.map((item) => item.key === row.key ? { ...item, stateConflictResolved: true } : item))}>Keep confirmed address</button>
                          <button type="button" onClick={() => setRows((current) => current.map((item) => item.key === row.key ? { ...item, stateConflictResolved: true, payload: { ...item.payload, state: item.csvState || item.payload.state } } : item))}>Keep CSV state</button>
                        </div>
                      )}
                    </td>
                    <td>
                      {!row.payload.client_name && <div>Missing client name</div>}
                      {!row.payload.status_id && <div>Missing project status</div>}
                      {!row.payload.location_confirmed && <div>Address unconfirmed</div>}
                      {Object.entries(row.payload)
                        .filter(([field, value]) => field.endsWith("_invalid") && value != null)
                        .map(([field, value]) => (
                          <div className="warning" key={field}>
                            Invalid {field.replace(/_invalid$/, "").replace(/_/g, " ")}: {value}. Correct the mapping or skip this field.
                          </div>
                        ))}
                      {row.addedToMap && <div>Asana “Added to Map”: {row.addedToMap}</div>}
                      {row.possibleExisting.length > 0 && <div>Possible legacy duplicate: {row.possibleExisting.map((item) => `#${item.id} ${item.client_name}`).join(", ")}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="asana-import__pagination">
            <button type="button" disabled={rowPage === 0} onClick={() => setRowPage((value) => value - 1)}>Previous</button>
            <span>Page {rowPage + 1} of {Math.max(1, Math.ceil(rows.length / pageSize))}</span>
            <button type="button" disabled={(rowPage + 1) * pageSize >= rows.length} onClick={() => setRowPage((value) => value + 1)}>Next</button>
            <button type="button" onClick={() => setStage("confirm")}>Continue to confirmation</button>
          </div>
        </div>
      )}

      {stage === "confirm" && (
        <div className="asana-import__confirm">
          <h2>Confirm import</h2>
          <p><strong>{rows.filter((row) => row.included && row.payload.location_confirmed && row.payload.client_name && row.payload.status_id).length}</strong> selected valid rows</p>
          <p><strong>{rows.filter((row) => !row.included).length}</strong> excluded rows</p>
          <p><strong>{rows.filter((row) => row.included && (!row.payload.location_confirmed || !row.payload.client_name || !row.payload.status_id)).length}</strong> unresolved selected rows</p>
          <p><strong>{rows.filter((row) => row.included && row.possibleExisting.length).length}</strong> possible legacy duplicates require manual inclusion choice</p>
          <div className="asana-import__actions">
            <button type="button" onClick={() => setStage("review")}>Back to review</button>
            <button type="button" onClick={importRows} disabled={importing}>{importing ? "Importing..." : "Confirm and import"}</button>
          </div>
          {importResult && (
            <div className="asana-import__result">
              <strong>Imported {importResult.imported}</strong> · Skipped {importResult.skipped} · Failed {importResult.failed}
              {(importResult.rows || []).map((item) => (
                <div key={item.rowKey || item.csvRow}>{item.csvRow ? `CSV row ${item.csvRow}: ` : ""}{item.status}{item.existingProjectId ? ` (Project #${item.existingProjectId})` : ""}{item.reason ? ` — ${item.reason}` : ""}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
