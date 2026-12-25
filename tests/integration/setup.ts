import { config } from "dotenv";

// Next.js reads .env.local; plain Node does not.
config({ path: ".env.local", quiet: true });
config({ quiet: true });

if (process.env.RUN_DB_TESTS !== "1") {
  console.error(
    "Database tests are opt-in. They create and delete their own rows (all prefixed " +
      '"itest_"), but run them against a development database only.\n' +
      "Set RUN_DB_TESTS=1 to continue.",
  );
  process.exit(1);
}
