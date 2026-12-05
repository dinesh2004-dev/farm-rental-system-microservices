import { useState, useMemo } from "react";
import { Calendar, Tractor, AlertCircle } from "lucide-react";
import { apiRequest } from "../utils/api";

function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function BookingModal({ equipment, session, onClose, onBookingCreated, notify }) {
  const today = useMemo(() => getTodayStr(), []);
  const [startDate, setStartDate] = useState(() => addDays(today, 1));
  const [endDate, setEndDate] = useState(() => addDays(today, 3));
  const [submitting, setSubmitting] = useState(false);

  const days = useMemo(() => {
    if (!startDate || !endDate) return 0;
    const start = new Date(startDate + "T09:00:00");
    const end = new Date(endDate + "T09:00:00");
    const diffMs = end.getTime() - start.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  }, [startDate, endDate]);

  const totalCost = days > 0 ? days * Number(equipment.pricePerDay) : 0;
  const isRenter = session?.role === "Renter";

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isRenter) {
      notify("Only Renter accounts can create bookings.", "error");
      return;
    }
    if (days < 1) {
      notify("End date must be at least 1 full day after start date.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const bookingId = await apiRequest("/api/bookings/create", {
        method: "POST",
        body: JSON.stringify({
          equipment: equipment.id,
          start_date: `${startDate}T09:00:00`,
          end_date: `${endDate}T09:00:00`,
          pricePerDay: Number(equipment.pricePerDay)
        })
      });

      notify(`Booking #${bookingId} created! Reserving equipment via Kafka Saga...`);
      onBookingCreated(bookingId);
    } catch (err) {
      notify(err.message || "Failed to create booking", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Book Equipment">
      <div className="modal-card booking-modal">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="type-chip small">
              <Tractor size={14} /> {equipment.equipmentType}
            </span>
            <h3>Book {equipment.equipmentName}</h3>
          </div>
          <button className="icon-close" type="button" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <p className="muted-text">{equipment.description}</p>

        {!isRenter && (
          <div className="inline-warning">
            <AlertCircle size={16} />
            <span>
              You are signed in as <strong>{session?.role}</strong>. Booking requires a{" "}
              <strong>Renter</strong> account.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack-form">
          <div className="two-col">
            <label className="field">
              <span>
                <Calendar size={13} /> Start Date
              </span>
              <input
                type="date"
                min={today}
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (endDate <= val) {
                    setEndDate(addDays(val, 1));
                  }
                }}
                required
              />
            </label>

            <label className="field">
              <span>
                <Calendar size={13} /> End Date
              </span>
              <input
                type="date"
                min={addDays(startDate || today, 1)}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </label>
          </div>

          <div className="cost-summary-box">
            <div className="cost-row">
              <span>Daily Rate</span>
              <strong>₹{Number(equipment.pricePerDay).toLocaleString("en-IN")} / day</strong>
            </div>
            <div className="cost-row">
              <span>Duration</span>
              <strong>{days > 0 ? `${days} day${days > 1 ? "s" : ""}` : "Select valid dates"}</strong>
            </div>
            <div className="cost-row total">
              <span>Estimated Total</span>
              <strong>₹{totalCost.toLocaleString("en-IN")}</strong>
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || !isRenter || days < 1}
            >
              {submitting ? "Creating Booking..." : "Confirm Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
