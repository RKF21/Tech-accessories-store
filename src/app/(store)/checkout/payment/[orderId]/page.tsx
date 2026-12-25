import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import GatewayPayButton from "@/components/checkout/gateway-pay-button";
import OtpConfirm from "@/components/checkout/otp-confirm";
import PaymentSimulator from "@/components/checkout/payment-simulator";
import { getCurrentSession } from "@/lib/auth-session";
import { getOtpState } from "@/lib/cod-otp";
import { getMyOrder } from "@/lib/orders";
import { isPaymentMethodEnabled } from "@/lib/payment-config";
import { getSslcommerzConfig } from "@/lib/sslcommerz";

export const metadata = {
  title: "Complete your order",
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ gateway?: string }>;
};

async function Content({ params, searchParams }: Props) {
  const [{ orderId }, { gateway }] = await Promise.all([params, searchParams]);

  const session = await getCurrentSession();
  if (!session?.user?.id) redirect("/sign-in");

  const order = await getMyOrder(orderId);
  if (!order) notFound();

  if (order.status === "CONFIRMED") {
    redirect(`/checkout/success?order=${encodeURIComponent(order.orderNumber)}`);
  }
  if (order.status === "CANCELLED") {
    redirect(`/checkout/cancel?order=${encodeURIComponent(order.orderNumber)}`);
  }

  const method = order.payments[0]?.method;
  let content: React.ReactNode = null;

  if (method === "SSLCOMMERZ") {
    const config = getSslcommerzConfig();
    if (!config) notFound();
    content = (
      <GatewayPayButton
        orderId={order.id}
        orderNumber={order.orderNumber}
        totalTk={order.totalTk}
        testMode={!config.live}
        gatewayResult={gateway}
      />
    );
  } else if (method === "COD") {
    const otp = await getOtpState(session.user.id, order.id);
    if (!otp) notFound();
    content = (
      <OtpConfirm
        orderId={order.id}
        orderNumber={order.orderNumber}
        maskedPhone={otp.maskedPhone}
        demoCode={otp.demoCode}
        attemptsLeft={otp.attemptsLeft}
        sendsLeft={otp.sendsLeft}
      />
    );
  } else if (
    method === "SIMULATED_ONLINE" &&
    isPaymentMethodEnabled("SIMULATED_ONLINE")
  ) {
    content = (
      <PaymentSimulator
        orderId={order.id}
        orderNumber={order.orderNumber}
        totalTk={order.totalTk}
      />
    );
  } else {
    notFound();
  }

  return (
    <main id="main-content" className="section-shell py-12">
      {content}
    </main>
  );
}

export default function PaymentPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          aria-busy="true"
          className="section-shell min-h-[60svh] py-16"
        >
          Loading…
        </main>
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
