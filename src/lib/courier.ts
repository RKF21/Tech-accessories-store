import { randomUUID } from "node:crypto";

export type ShipmentInput = {
  orderNumber: string;
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  /** Cash the courier must collect at the door (0 when already paid online). */
  amountToCollectTk: number;
  itemCount: number;
};

export type CourierProvider = {
  id: string;
  label: string;
  createShipment(
    input: ShipmentInput,
  ): Promise<{ consignmentId: string; trackingCode: string }>;
};

export const COURIER_LABELS: Record<string, string> = { mock: "Demo courier" };

/**
 * A stand-in courier for demonstrations: it books nothing anywhere and simply
 * returns a made-up tracking code. A real provider (for example Pathao) plugs
 * in here by implementing the same {@link CourierProvider} interface.
 */
export const mockCourier: CourierProvider = {
  id: "mock",
  label: COURIER_LABELS.mock,
  async createShipment() {
    const code = `MOCK-${randomUUID().slice(0, 8).toUpperCase()}`;
    return { consignmentId: code, trackingCode: code };
  },
};

/** Courier booking is off unless COURIER_PROVIDER names a supported provider. */
export function getCourierProvider(
  env: Record<string, string | undefined> = process.env,
): CourierProvider | null {
  return env.COURIER_PROVIDER === "mock" ? mockCourier : null;
}
