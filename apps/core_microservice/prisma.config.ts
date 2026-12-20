import dotenv from "dotenv";
import path from "node:path";
import { defineConfig, env } from "prisma/config";

dotenv.config({
    path: path.resolve(__dirname, "../../.env")
});

//fallback for ci
const db = env("CORE_MICROSERVICE_DATABASE_URL") || "postgresql://postgres:postgres@localhost:5432/innogram_core"

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: db,
  },
});
