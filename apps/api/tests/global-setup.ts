import { execSync } from "node:child_process";

/** Apply migrations to the test database. Each test file truncates tables itself (see helpers.resetDb). */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://ayurcare:ayurcare@localhost:5432/ayurcare_test";
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}
