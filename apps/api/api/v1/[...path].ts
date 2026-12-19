import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApiRequest } from "../../src/app.js";
import { bootstrapInitialAdmin } from "../../src/modules/auth/bootstrap.js";

export const config = { api: { bodyParser: false } };

let bootstrap: Promise<void> | undefined;

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (!bootstrap) {
    bootstrap = bootstrapInitialAdmin().catch((error: unknown) => {
      bootstrap = undefined;
      throw error;
    });
  }
  await bootstrap;
  handleApiRequest(request, response);
}
