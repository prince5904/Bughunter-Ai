import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users, projects, websites, notifications } from "@/lib/db/schema";
import { createLogger } from "@/lib/logger";

const log = createLogger("db:seed");

/**
 * Local development seed script ONLY.
 * Never used in production or real user reports.
 */
async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run local development seed script in production.");
  }

  if (process.env.ALLOW_DEV_SEED !== "true") {
    throw new Error(
      "Set ALLOW_DEV_SEED=true explicitly to run the local development seed script."
    );
  }

  const db = getDb();
  const devEmail = "dev@bughunter.local";

  let [devUser] = await db.select().from(users).where(eq(users.email, devEmail)).limit(1);

  if (!devUser) {
    [devUser] = await db
      .insert(users)
      .values({
        name: "Local Developer",
        email: devEmail,
      })
      .returning();
    log.info({ userId: devUser.id }, "Created local dev user");
  }

  const existingProjects = await db
    .select()
    .from(projects)
    .where(eq(projects.userId, devUser.id));

  let projectId: string;
  if (existingProjects.length === 0) {
    const [project] = await db
      .insert(projects)
      .values({
        userId: devUser.id,
        name: "Local Dev Project",
        description: "Development-only project for testing BugHunter AI locally",
      })
      .returning();
    projectId = project.id;
    log.info({ projectId }, "Created local dev project");
  } else {
    projectId = existingProjects[0].id;
  }

  const existingWebsites = await db
    .select()
    .from(websites)
    .where(eq(websites.userId, devUser.id));

  if (existingWebsites.length === 0) {
    const [site] = await db
      .insert(websites)
      .values({
        userId: devUser.id,
        projectId,
        name: "Example Public Site",
        url: "https://example.com",
        status: "active",
      })
      .returning();
    log.info({ websiteId: site.id }, "Created local dev website");
  }

  await db.insert(notifications).values({
    userId: devUser.id,
    type: "system",
    title: "Local development seed completed",
    message: "Your local development environment is ready.",
    read: false,
  });

  log.info("Local development seed completed successfully");
}

seed().catch((err) => {
  log.error({ err }, "Seed script failed");
  process.exit(1);
});
