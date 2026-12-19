import { Pool, type PoolClient } from "pg";

type QueryRow = Record<string, unknown>;

let pool: Pool | undefined;

function getConnectionString(): string | undefined {
  return process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getConnectionString());
}

function getPool(): Pool {
  const connectionString = getConnectionString();
  if (!connectionString) {
    throw new Error("SUPABASE_DB_URL or POSTGRES_URL is not configured.");
  }
  pool ??= new Pool({ connectionString });
  return pool;
}

export async function query<Row extends QueryRow = QueryRow>(
  text: string,
  values?: (string | number | boolean | null)[],
): Promise<{ rows: Row[] }> {
  const result = await getPool().query<Row>(text, values);
  return { rows: result.rows };
}

export async function withTransaction<T>(
  action: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  let releaseError: Error | undefined;
  try {
    await client.query("begin");
    const result = await action(client);
    await client.query("commit");
    return result;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch (rollbackError) {
      releaseError =
        rollbackError instanceof Error
          ? rollbackError
          : new Error("Database transaction rollback failed.");
      console.error("Database transaction rollback failed.", rollbackError);
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}
