import "server-only";

import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

type AppDatabase = PostgresJsDatabase<typeof schema>;
type DatabaseCache = typeof globalThis & {
  __kanbanDatabase?: AppDatabase;
  __kanbanSql?: Sql;
};

const globalDatabase = globalThis as DatabaseCache;

export function getDatabase(): AppDatabase {
  if (globalDatabase.__kanbanDatabase) return globalDatabase.__kanbanDatabase;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL não configurada. Crie um banco Neon exclusivo para o ambiente de teste.",
    );
  }

  const sqlClient = postgres(connectionString, {
    max: 1,
    prepare: false,
    connect_timeout: 10,
    idle_timeout: 20,
  });
  globalDatabase.__kanbanSql = sqlClient;
  globalDatabase.__kanbanDatabase = drizzle(sqlClient, { schema });
  return globalDatabase.__kanbanDatabase;
}

export function getSqlClient(): Sql {
  getDatabase();
  const sqlClient = globalDatabase.__kanbanSql;
  if (!sqlClient) throw new Error("Conexão PostgreSQL não inicializada.");
  return sqlClient;
}
