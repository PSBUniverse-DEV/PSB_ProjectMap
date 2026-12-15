"use client";

import styles from "@/modules/psbpages/documentation/pages/DocumentationView.module.css";

export const GUIDE_PREVIEW_IDS = new Set([
  "project-search",
  "project-filter",
  "project-edit",
  "project-comments",
  "run-create",
  "run-route",
  "run-master-review",
  "run-manifest",
  "run-paid-sheet",
  "run-calendar",
  "analytics-filter",
  "analytics-pin",
  "setup-color",
]);

function PreviewFrame({ label, children }) {
  return (
    <div className={styles.guidePreview} role="region" aria-label={`${label} control example`}>
      <div className={styles.guidePreviewLabel}>Example controls — not interactive</div>
      <div className={styles.guidePreviewCanvas}>{children}</div>
    </div>
  );
}

function Field({ label, value, placeholder, type = "text" }) {
  return (
    <label className={styles.guidePreviewField}>
      <span>{label}</span>
      {type === "select" ? (
        <select value={value || ""} disabled>
          <option>{value || "Select..."}</option>
        </select>
      ) : (
        <input type={type} value={value || ""} placeholder={placeholder} readOnly />
      )}
    </label>
  );
}

export default function ProjectMapGuidePreview({ previewId }) {
  if (!GUIDE_PREVIEW_IDS.has(previewId)) return null;

  switch (previewId) {
    case "project-search":
      return (
        <PreviewFrame label="Project map search">
          <div className={styles.guidePreviewSearchRow}>
            <input readOnly value="" placeholder="Search by address, city, ZIP, place name, coordinates, or Google Maps link" />
            <button type="button" disabled>Search</button>
          </div>
          <button type="button" disabled>Create Project</button>
        </PreviewFrame>
      );
    case "project-filter":
      return (
        <PreviewFrame label="Project search and filters">
          <div className={styles.guidePreviewTabs}>
            <button type="button" disabled>All</button>
            <button type="button" disabled>Open</button>
            <button type="button" disabled>Scheduled</button>
          </div>
          <div className={styles.guidePreviewToolbar}>
            <input readOnly value="" placeholder="Search..." />
            <button type="button" disabled>Filters</button>
            <button type="button" disabled>Clear All</button>
            <button type="button" disabled>Apply Filters</button>
          </div>
          <label className={styles.guidePreviewCheck}>
            <input type="checkbox" readOnly checked={false} />
            Show Labels
          </label>
        </PreviewFrame>
      );
    case "project-edit":
      return (
        <PreviewFrame label="Project details and edit action">
          <div className={styles.guidePreviewCard}>
            <div><strong>Sample Project</strong></div>
            <div>Project Address: 123 Example Road</div>
            <button type="button" disabled>Edit project</button>
          </div>
          <div className={styles.guidePreviewGrid}>
            <Field label="Client Name" value="Sample Customer" />
            <Field label="Project Address" value="123 Example Road" />
            <Field label="Project Status" value="Waiting for Permit" type="select" />
            <Field label="Arrival From" value="2026-06-12" type="date" />
            <Field label="Arrival By" value="2026-06-12" type="date" />
          </div>
          <div className={styles.guidePreviewActions}>
            <button type="button" disabled>Save Changes</button>
            <button type="button" disabled>Cancel</button>
          </div>
        </PreviewFrame>
      );
    case "project-comments":
      return (
        <PreviewFrame label="Project comments and files">
          <div className={styles.guidePreviewTabs}>
            <button type="button" disabled>Comments</button>
            <button type="button" disabled>Files</button>
            <button type="button" disabled>Project Status History</button>
          </div>
          <textarea readOnly value="" placeholder="Write a comment..." />
          <button type="button" disabled>Post</button>
          <button type="button" disabled>Attach file</button>
        </PreviewFrame>
      );
    case "run-create":
      return (
        <PreviewFrame label="Create run">
          <div className={styles.guidePreviewGrid}>
            <Field label="Run Name *" value="North Texas Loop" />
            <Field label="Origin *" value="Select origin..." type="select" />
            <Field label="Status *" value="Scheduled" type="select" />
            <Field label="Run Date *" value="2026-06-12" type="date" />
            <Field label="Installer" value="" />
            <Field label="Remarks" value="" />
          </div>
          <button type="button" disabled>+ New Run</button>
          <button type="button" disabled>Create Run</button>
        </PreviewFrame>
      );
    case "run-route":
      return (
        <PreviewFrame label="Add to Run and recalculate">
          <div className={styles.guidePreviewContextMenu}>
            <strong>Map marker menu</strong>
            <button type="button" disabled>Add to Run</button>
          </div>
          <div className={styles.guidePreviewCard}>
            <strong>Change Sample Farm&apos;s arrival date?</strong>
            <span>Example: run date is June 12, 12:00 AM</span>
            <div className={styles.guidePreviewActions}>
              <button type="button" disabled>Yes</button>
              <button type="button" disabled>No</button>
            </div>
          </div>
          <div className={styles.guidePreviewStops}>
            <div>1. North Texas Loop</div>
            <div>2. Sample Farm</div>
            <button type="button" disabled>Recalculate</button>
          </div>
        </PreviewFrame>
      );
    case "run-master-review":
      return (
        <PreviewFrame label="Run Master List review">
          <input readOnly value="" placeholder="Search by run name, run code, origin, or installer..." />
          <div className={styles.guidePreviewTabs}>
            <button type="button" disabled>Run Data</button>
            <button type="button" disabled>Project Data (2)</button>
          </div>
          <div className={styles.guidePreviewActions}>
            <span>Sample Farm</span>
            <button type="button" disabled>📎 Paperclip</button>
          </div>
        </PreviewFrame>
      );
    case "run-manifest":
      return (
        <PreviewFrame label="Run manifest print action">
          <div className={styles.guidePreviewActions}>
            <span>North Texas Loop</span>
            <button type="button" disabled>Print Manifest</button>
          </div>
        </PreviewFrame>
      );
    case "run-paid-sheet":
      return (
        <PreviewFrame label="Paid Sheet actions">
          <div className={styles.guidePreviewActions}>
            <button type="button" disabled>Edit</button>
            <button type="button" disabled>Print Paid Sheet</button>
          </div>
          <div>Conditional: Print Paid Sheet appears only after the installer and every stop payment method are set.</div>
          <div className={styles.guidePreviewGrid}>
            <Field label="Installer" value="" />
            <Field label="Payment Method" value="Select payment method..." type="select" />
          </div>
        </PreviewFrame>
      );
    case "run-calendar":
      return (
        <PreviewFrame label="Run Calendar">
          <input readOnly value="" placeholder="Search run, customer, or team..." />
          <div className={styles.guidePreviewTabs}>
            <button type="button" disabled>All</button>
            <button type="button" disabled>On Track</button>
            <button type="button" disabled>Behind</button>
            <button type="button" disabled>Rescheduled</button>
            <button type="button" disabled>Completed / Cancelled</button>
          </div>
          <div className={styles.guidePreviewToolbar}>
            <button type="button" disabled>‹ Prev</button>
            <button type="button" disabled>Today</button>
            <button type="button" disabled>Next ›</button>
            <input type="month" value="2026-06" readOnly />
            <select disabled>
              <option>Completed / Cancelled: last 3 months</option>
            </select>
          </div>
        </PreviewFrame>
      );
    case "analytics-filter":
      return (
        <PreviewFrame label="Analytics filters">
          <div className={styles.guidePreviewToolbar}>
            <label>Period <select disabled><option>Custom</option></select></label>
            <label>State <select disabled><option>All states</option></select></label>
            <label>Building category <select disabled><option>All categories</option></select></label>
            <Field label="From" value="2026-05-16" type="date" />
            <Field label="To" value="2026-06-15" type="date" />
            <button type="button" disabled>Apply</button>
            <button type="button" disabled>Reset</button>
            <button type="button" disabled>↻ Refresh</button>
          </div>
          <div className={styles.guidePreviewActions}>
            <button type="button" disabled>Table</button>
            <button type="button" disabled>View records behind this number</button>
          </div>
        </PreviewFrame>
      );
    case "analytics-pin":
      return (
        <PreviewFrame label="Analytics report controls">
          <div className={styles.guidePreviewActions}>
            <strong>Sample report</strong>
            <button type="button" disabled>📌 Pin</button>
            <button type="button" disabled>Table</button>
            <button type="button" disabled>↑</button>
            <button type="button" disabled>↓</button>
          </div>
        </PreviewFrame>
      );
    case "setup-color":
      return (
        <PreviewFrame label="Setup color controls">
          <div className={styles.guidePreviewTabs}>
            <button type="button" disabled>Tables</button>
            <button type="button" disabled>Project Statuses</button>
            <button type="button" disabled>States</button>
          </div>
          <div className={styles.guidePreviewGrid}>
            <button type="button" disabled>Edit</button>
            <label className={styles.guidePreviewField}>
              <span>Display Color</span>
              <input type="color" value="#1e6fa8" readOnly />
            </label>
            <button type="button" disabled>Save Changes</button>
          </div>
        </PreviewFrame>
      );
    default:
      return null;
  }
}
