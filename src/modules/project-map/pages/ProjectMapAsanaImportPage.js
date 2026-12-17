import Link from "next/link";
import { loadPageAccess, loadProjectMapSetup, loadProjectStatusTabAccess } from "../data/projectMap.server";
import { PROJECT_MAP_PAGES } from "../data/projectMap.data";
import ProjectMapAccessBlocked from "../components/ProjectMapAccessBlocked";
import AsanaImportWorkspace from "./setup/AsanaImportWorkspace";
import "./setup/setup-workspace.css";

export const dynamic = "force-dynamic";

export default async function ProjectMapAsanaImportPage() {
  if (!(await loadPageAccess(PROJECT_MAP_PAGES.asanaImport))) {
    const access = await loadProjectStatusTabAccess();
    return <ProjectMapAccessBlocked access={{ ...access, reason: "no-page-access" }} page="Asana Import" />;
  }

  const setup = await loadProjectMapSetup();

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", padding: "12px 20px", background: "#fff", borderBottom: "1px solid #e2e8f0" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "20px", color: "#1e293b" }}>Asana Import</h1>
          <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#64748b" }}>Review and import Asana projects into Project Map.</p>
        </div>
        <Link href={PROJECT_MAP_PAGES.map} style={{ color: "#334155", fontSize: "13px", textDecoration: "none" }}>
          Back to Project Map
        </Link>
      </header>
      <AsanaImportWorkspace setup={setup} />
    </main>
  );
}
