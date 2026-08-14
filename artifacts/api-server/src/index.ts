import app from "./app";
import { logger } from "./lib/logger";
import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { isNull } from "drizzle-orm";
import { categorizeItems } from "./lib/agents/categorization";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Re-categorize any items left uncategorized from a previous crashed run
  db.select({ id: itemsTable.id })
    .from(itemsTable)
    .where(isNull(itemsTable.intentType))
    .then((rows) => {
      if (rows.length === 0) return;
      logger.info({ count: rows.length }, "Found uncategorized items — running recovery categorization");
      const ids = rows.map((r) => r.id);
      categorizeItems(ids).catch((e) => {
        logger.warn({ err: e }, "Recovery categorization failed");
      });
    })
    .catch(() => {});
});
