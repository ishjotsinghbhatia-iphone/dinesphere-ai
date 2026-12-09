import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { CheckoutClient } from "@/components/customer/checkout-client";

export default async function CheckoutPage() {
  const tenant = await getActiveTenant();
  const actor = await resolveActor(tenant.restaurant.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900">
          Checkout — {tenant.restaurant.name}
        </h1>
        <p className="text-sm text-stone-600">
          Dine-in, Takeaway, or Delivery with instant server-verified GST billing.
        </p>
      </div>

      {!tenant.connected ? (
        <DatabaseSetupNotice section="Checkout & Order Placement" />
      ) : (
        <CheckoutClient
          settings={tenant.settings}
          defaultName={actor.fullName ?? ""}
        />
      )}
    </div>
  );
}
