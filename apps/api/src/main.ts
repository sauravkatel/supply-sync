import { resolve } from "node:path";

import dotenv from "dotenv";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

import { createApiServer } from "./app.js";

const port = Number(process.env.PORT ?? 8000);
const server = createApiServer();

server.listen(port, () => {
  console.log(`SupplySync API listening on port ${port}`);
});
