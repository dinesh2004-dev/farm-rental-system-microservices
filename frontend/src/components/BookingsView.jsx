import { useState, useEffect, useCallback } from "react";
import { RefreshCw, Calendar, CreditCard, CheckCircle2, Clock, XCircle } from "lucide-react";
import { apiRequest } from "../utils/api";

function formatDate(isoStr) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function BookingStatusBadge({ status }) {
  if (status === "Approved") {
    return (
      <span className="status-badge available">
        <CheckCircle2 size={13} /> Approved
      </span>
    );
  }
  if (status === "Cancelled") {
    return (
      <span className="status-badge cancelled">
        <XCircle size={13} /> Cancelled
      </span>
    );
  }
  return (
    <span className="status-badge reserved">
      <Clock size={13} /> {status || "Pending"}
    </span>
  );
}

function PaymentStatusBadge({ status }) {
  if (status === "PAID") {
    return <span className="status-badge available">PAID</span>;
  }
  if (status === "FAILED") {
    return <span className="status-badge cancelled">FAILED</span>;
  }
  return <span className="status-badge reserved">{status || "PENDING"}</span>;
}

export default function BookingsView({
  onPayBooking,
  payingBookingId,
  refreshTrigger,
  onGoMarketplace,
  notify
}) {
  const [bookings, setBookings] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  const [loading, setLoading] = useState(true);

  const loadBookings = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [bookingList, equipmentList] = await Promise.all([
          apiRequest("/api/bookings/my"),
          apiRequest("/api/equipments").catch(() => [])
        ]);

        const map = {};
        if (Array.isArray(equipmentList)) {
          for (const eq of equipmentList) {
            map[eq.id] = eq;
          }
        }
        setEquipmentMap(map);
        setBookings(Array.isArray(bookingList) ? bookingList : []);
      } catch (err) {
        if (!silent) {
          notify(err.message || "Failed to load bookings", "error");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadBookings(false);
  }, [loadBookings, refreshTrigger]);

  // Auto-poll every 3s while any booking is Pending reservation or awaiting PAID sync
  useEffect(() => {
    const hasPending = bookings.some(
      (b) =>
        b.bookingStatus === "Pending" ||
        (b.bookingStatus === "Approved" && b.paymentStatus === "PENDING" && refreshTrigger > 0)
    );
    if (!hasPending) return undefined;

    const timer = setInterval(() => {
      loadBookings(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [bookings, loadBookings]);

  const approvedUnpaidCount = bookings.filter(
    (b) => b.bookingStatus === "Approved" && b.paymentStatus !== "PAID"
  ).length;

  return (
    <main className="dashboard-section">
      <div className="container">
        <div className="welcome-banner">
          <div>
            <span className="banner-tag">Booking Saga Tracker</span>
            <h2>My Equipment Bookings</h2>
            <p>
              New bookings start as <strong>Pending</strong> and switch to{" "}
              <strong>Approved</strong> once equipment-service reserves the machine (~5s).
            </p>
          </div>
          <div className="session-summary">
            <div className="summary-chip">
              <small>Total Bookings</small>
              <strong>{bookings.length}</strong>
            </div>
            <div className="summary-chip">
              <small>Ready to Pay</small>
              <strong>{approvedUnpaidCount}</strong>
            </div>
          </div>
        </div>

        <div className="bookings-header-bar">
          <h3>Recent Reservations</h3>
          <div className="toolbar-actions">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => loadBookings(false)}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? "spin" : ""} />
              Refresh Status
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onGoMarketplace}>
              + New Booking
            </button>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">
            <p>Loading your bookings...</p>
          </div>
        ) : bookings.length === 0 ? (
          <div className="empty-state">
            <h3>No bookings yet</h3>
            <p>Browse the Marketplace and book your first farm machine.</p>
          </div>
        ) : (
          <div className="bookings-list">
            {bookings.map((b) => {
              const eq = equipmentMap[b.equipment];
              const canPay = b.bookingStatus === "Approved" && b.paymentStatus !== "PAID";

              return (
                <article key={b.id} className="booking-card">
                  <div className="booking-card-main">
                    <div className="booking-id-row">
                      <strong>Booking #{b.id}</strong>
                      <BookingStatusBadge status={b.bookingStatus} />
                      <PaymentStatusBadge status={b.paymentStatus} />
                    </div>

                    <h4 className="booking-equipment-name">
                      {eq ? `${eq.equipmentName} (${eq.equipmentType})` : `Equipment #${b.equipment}`}
                    </h4>

                    <div className="booking-dates">
                      <span>
                        <Calendar size={14} /> {formatDate(b.start_date)} → {formatDate(b.end_date)}
                      </span>
                      <span className="saga-id-tag">Saga: {String(b.sagaId || "").slice(0, 8)}…</span>
                    </div>
                  </div>

                  <div className="booking-card-side">
                    <div className="price-block">
                      <strong>₹{Number(b.totalCost).toLocaleString("en-IN")}</strong>
                      <span>total</span>
                    </div>

                    {canPay ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={payingBookingId === b.id}
                        onClick={() => onPayBooking(b)}
                      >
                        <CreditCard size={14} />
                        {payingBookingId === b.id ? "Opening Razorpay..." : "Pay Now"}
                      </button>
                    ) : b.paymentStatus === "PAID" ? (
                      <span className="paid-note">Payment Complete</span>
                    ) : b.bookingStatus === "Pending" ? (
                      <span className="waiting-note">Awaiting reservation…</span>
                    ) : (
                      <span className="cancelled-note">Unavailable</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
