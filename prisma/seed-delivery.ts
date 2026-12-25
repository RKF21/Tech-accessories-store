import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not configured.");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  await prisma.deliveryOption.upsert({
    where: { code: "DEMO_STANDARD" },
    update: {},
    create: {
      code: "DEMO_STANDARD",
      name: "Demo standard delivery",
      description: "Development-only delivery option; not a real delivery promise.",
      feeTk: 0,
      isActive: true,
    },
  });
  console.log("Demo delivery option is available. Existing configuration was preserved.");
}

main()
  .catch(() => {
    console.error("Delivery seed failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
