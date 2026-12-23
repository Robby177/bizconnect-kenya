import postgres from "postgres";
// A local fallback keeps the app buildable before deployment secrets are configured.
// All database-backed routes still require a real DATABASE_URL at runtime.
const databaseUrl = process.env.DATABASE_URL || "postgres://placeholder:placeholder@127.0.0.1:5432/bizconnect";
export const sql = postgres(databaseUrl, { max: 5, idle_timeout: 20, connect_timeout: 10, prepare: false });
