const GATEWAY_BASE_URL = `${window.location.protocol}//${window.location.hostname}:8088`;

async function payNow() {
  const bookingId = Number(document.getElementById("bookingId").value);
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    alert("Please enter a valid Booking ID.");
    return;
  }

  const token = localStorage.getItem("jwt_token");
  if (!token) {
    alert("JWT token missing: set localStorage.setItem('jwt_token', '<token>') first.");
    return;
  }

  const response = await fetch(`${GATEWAY_BASE_URL}/api/payments/create-order`,
    {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        bookingId: bookingId
      })
    });

  if (!response.ok) {
    const errorText = await response.text();
    alert("Failed to create payment order (" + response.status + "): " + errorText);
    return;
  }

  const orderData = await response.json();

  openRazorPay(orderData);
}
function openRazorPay(orderData) {

  const options = {
    key: orderData.key,
    amount: orderData.amount,
    currency: orderData.currency,
    order_id: orderData.orderId,
    name: "Farm Rental System",
    description: "Equipment Booking Payment",
    handler: function (response) {
      verifyPayment(response);
    },
    theme: {
      color: "#3399cc"
    }

  };
  const rzp = new Razorpay(options);
  rzp.open();
}

async function verifyPayment(response) {
  const token = localStorage.getItem("jwt_token");
  const res = await fetch(`${GATEWAY_BASE_URL}/api/payments/verify`, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      razorpayPaymentId: response.razorpay_payment_id,
      razorpayOrderId: response.razorpay_order_id,
      razorpaySignature: response.razorpay_signature
    })
  });

  if (res.ok) {
    alert("Payment Successful!");
  }
  else {
    alert("Payment Verification Failed!");
  }
}
