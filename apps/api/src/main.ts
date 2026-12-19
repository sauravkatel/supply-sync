import { resolve } from "node:path";

import dotenv from "dotenv";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

import { createApiServer } from "./app.js";
import { isDatabaseConfigured } from "./database.js";
import { bootstrapInitialAdmin } from "./modules/auth/bootstrap.js";

console.info(
  `Database connection: ${isDatabaseConfigured() ? "configured (value redacted)" : "not configured"}`,
);

const port = Number(process.env.PORT ?? 8000);
const server = createApiServer();

void bootstrapInitialAdmin()
  .then(() => {
    server.listen(port, () => {
      console.log(`SupplySync API listening on port ${port}`);
    });
  })
  .catch((error: unknown) => {
    console.error("API startup failed.", error);
    process.exitCode = 1;
  });
