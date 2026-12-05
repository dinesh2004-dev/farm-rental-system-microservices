import { apiRequest } from "./api";

export function launchRazorpayCheckout({ booking, session, onVerified, notify, onDone }) {
  if (typeof window.Razorpay !== "function") {
    notify("Razorpay checkout script failed to load. Check internet connection.", "error");
    onDone?.();
    return;
  }

  apiRequest("/api/payments/create-order", {
    method: "POST",
    body: JSON.stringify({ bookingId: booking.id })
  })
    .then((orderData) => {
      const orderId = orderData?.orderId || orderData?.OrderId;
      if (!orderData?.key || !orderId) {
        throw new Error("Invalid payment order details returned from server.");
      }

      const options = {
        key: orderData.key,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        order_id: orderId,
        name: "AgriRent",
        description: `Booking #${booking.id} — Farm Equipment Rental`,
        prefill: {
          email: session?.email || ""
        },
        theme: {
          color: "#15803d"
        },
        handler: async function (rzpResponse) {
          try {
            await apiRequest("/api/payments/verify", {
              method: "POST",
              body: JSON.stringify({
                razorpayPaymentId: rzpResponse.razorpay_payment_id,
                razorpayOrderId: rzpResponse.razorpay_order_id,
                razorpaySignature: rzpResponse.razorpay_signature
              })
            });
            notify(`Payment verified for Booking #${booking.id}!`);
            onVerified?.(booking.id);
          } catch (verifyErr) {
            notify(verifyErr.message || "Payment verification failed!", "error");
          } finally {
            onDone?.();
          }
        },
        modal: {
          ondismiss: function () {
            onDone?.();
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (resp) => {
        const reason = resp?.error?.description || "Payment failed in Razorpay.";
        notify(reason, "error");
        onDone?.();
      });
      rzp.open();
    })
    .catch((err) => {
      notify(err.message || "Failed to initiate payment order.", "error");
      onDone?.();
    });
}
