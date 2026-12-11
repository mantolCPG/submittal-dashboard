import { PrismaClient } from "@prisma/client";
import csi from "./csi-seed.json";

const prisma = new PrismaClient();

// Six types from the Submittal Log Generator V3. formaName must match Forma's configured types.
const TYPES = [
  { name: "Product Data", defaultOn: true },
  { name: "Shop Drawings", defaultOn: false },
  { name: "Samples", defaultOn: false },
  { name: "Certificates", defaultOn: false },
  { name: "Warranties", defaultOn: false },
  { name: "O&M Manuals", defaultOn: false },
];

async function main() {
  for (const c of csi as { seq: number; division: string; code: string; title: string; scope: string }[]) {
    await prisma.csiSection.upsert({
      where: { code: c.code },
      update: {},
      create: { code: c.code, division: c.division, title: c.title, scope: c.scope, sortOrder: c.seq },
    });
  }
  for (const [i, t] of TYPES.entries()) {
    await prisma.submittalType.upsert({
      where: { name: t.name },
      update: {},
      create: { name: t.name, formaName: t.name, sortOrder: i, defaultOn: t.defaultOn },
    });
  }
  console.log(`Seeded ${csi.length} CSI sections and ${TYPES.length} submittal types.`);
}

main().finally(() => prisma.$disconnect());
