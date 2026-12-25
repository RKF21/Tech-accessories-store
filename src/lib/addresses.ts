import "server-only";

import { prisma } from "@/lib/prisma";

export type SavedAddress = {
  id: string;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string | null;
  area: string;
  city: string;
  postalCode: string | null;
};

export async function getSavedAddressesForUser(userId: string): Promise<SavedAddress[]> {
  return prisma.address.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 5,
    select: {
      id: true,
      recipientName: true,
      phone: true,
      addressLine1: true,
      addressLine2: true,
      area: true,
      city: true,
      postalCode: true,
    },
  });
}
