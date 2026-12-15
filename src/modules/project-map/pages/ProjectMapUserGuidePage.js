import fs from "node:fs/promises";
import path from "node:path";
import { loadPageAccess, loadProjectStatusTabAccess } from "../data/projectMap.server";
import { PROJECT_MAP_PAGES } from "../data/projectMap.data";
import ProjectMapAccessBlocked from "../components/ProjectMapAccessBlocked";
import DocumentationView from "@/modules/psbpages/documentation/pages/DocumentationView";

export const dynamic = "force-dynamic";

const GUIDE_MANIFEST = [
  {
    id: "project-map-user-guide",
    title: "Project Map User Guide",
    icon: "map-location-dot",
    sections: [{ id: "user-guide", title: "User Guide" }],
  },
];

export default async function ProjectMapUserGuidePage() {
  const access = await loadProjectStatusTabAccess();
  if (access.reason !== "ok") {
    return <ProjectMapAccessBlocked access={access} page="Project Map User Guide" />;
  }

  if (!(await loadPageAccess(PROJECT_MAP_PAGES.map))) {
    return (
      <ProjectMapAccessBlocked
        access={{ ...access, reason: "no-page-access" }}
        page="Project Map User Guide"
      />
    );
  }

  const content = await fs.readFile(
    path.join(process.cwd(), "docs", "11-project-map-user-guide", "user-guide.md"),
    "utf-8"
  );

  return (
    <DocumentationView
      appearance="guide"
      manifest={GUIDE_MANIFEST}
      initialSection={{
        id: "user-guide",
        title: "User Guide",
        chapterId: "project-map-user-guide",
        chapterTitle: "Project Map User Guide",
        content,
      }}
      title="Project Map User Guide"
    />
  );
}
