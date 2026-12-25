import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: pnpm admin:promote <email>");
    process.exit(1);
  }

  // Imported late so DATABASE_URL is loaded first.
  const { promoteToAdmin } = await import("../src/lib/admin-users");
  const { prisma } = await import("../src/lib/prisma");

  try {
    const result = await promoteToAdmin(email);
    console.log(
      result.changed
        ? `${email} is now an administrator.`
        : `${email} is already an administrator.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
