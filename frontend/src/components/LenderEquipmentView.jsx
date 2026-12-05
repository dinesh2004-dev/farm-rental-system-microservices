import { useState, useEffect } from "react";
import { PlusCircle, Tractor, RefreshCw, CheckCircle2, Clock } from "lucide-react";
import { apiRequest } from "../utils/api";

const EQUIPMENT_TYPES = ["Tractor", "Harvester", "Plow", "Seeder", "Sprayer", "Drone"];

export default function LenderEquipmentView({ session, notify }) {
  const [myEquipments, setMyEquipments] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    equipmentName: "",
    equipmentType: "Tractor",
    pricePerDay: "",
    description: ""
  });

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function loadMyEquipments() {
    setLoadingList(true);
    try {
      const data = await apiRequest(`/api/equipments/user/${session.userId}`);
      setMyEquipments(Array.isArray(data) ? data : []);
    } catch (err) {
      notify(err.message || "Failed to load your listed equipment", "error");
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadMyEquipments();
  }, [session.userId]);

  async function handleAddEquipment(e) {
    e.preventDefault();
    const price = Number(form.pricePerDay);
    if (!Number.isFinite(price) || price <= 0) {
      notify("Price per day must be greater than 0.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiRequest("/api/equipments/save", {
        method: "POST",
        body: JSON.stringify({
          equipmentName: form.equipmentName.trim(),
          equipmentType: form.equipmentType,
          pricePerDay: price,
          description: form.description.trim()
        })
      });

      notify(typeof result === "string" ? result : "Equipment added successfully!");
      setForm({
        equipmentName: "",
        equipmentType: "Tractor",
        pricePerDay: "",
        description: ""
      });
      await loadMyEquipments();
    } catch (err) {
      notify(err.message || "Could not save equipment", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="dashboard-section">
      <div className="container lender-layout">
        {/* Left: Add Equipment Form */}
        <section className="panel-card">
          <div className="panel-header">
            <div className="panel-icon">
              <PlusCircle size={20} />
            </div>
            <div>
              <h2>List New Equipment</h2>
              <p>Add machinery for nearby renters to book.</p>
            </div>
          </div>

          <form onSubmit={handleAddEquipment} className="stack-form">
            <label className="field">
              <span>Equipment Name</span>
              <input
                type="text"
                value={form.equipmentName}
                onChange={(e) => updateField("equipmentName", e.target.value)}
                placeholder="John Deere 5050D Tractor"
                required
              />
            </label>

            <div className="two-col">
              <label className="field">
                <span>Equipment Type</span>
                <select
                  value={form.equipmentType}
                  onChange={(e) => updateField("equipmentType", e.target.value)}
                >
                  {EQUIPMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Price Per Day (₹)</span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={form.pricePerDay}
                  onChange={(e) => updateField("pricePerDay", e.target.value)}
                  placeholder="1500"
                  required
                />
              </label>
            </div>

            <label className="field">
              <span>Description</span>
              <textarea
                rows="3"
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                placeholder="50 HP tractor with rotary tiller attachment, well maintained..."
                required
              />
            </label>

            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              {submitting ? "Listing Equipment..." : "Publish Equipment"}
            </button>
          </form>
        </section>

        {/* Right: My Listed Equipment */}
        <section className="panel-card">
          <div className="panel-header-split">
            <div className="panel-header">
              <div className="panel-icon">
                <Tractor size={20} />
              </div>
              <div>
                <h2>My Listings ({myEquipments.length})</h2>
                <p>Equipment registered under User #{session.userId}.</p>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={loadMyEquipments}
              disabled={loadingList}
            >
              <RefreshCw size={14} className={loadingList ? "spin" : ""} />
              Refresh
            </button>
          </div>

          {loadingList ? (
            <div className="empty-state compact">
              <p>Loading your equipment...</p>
            </div>
          ) : myEquipments.length === 0 ? (
            <div className="empty-state compact">
              <h3>No equipment listed yet</h3>
              <p>Use the form on the left to add your first farm machine.</p>
            </div>
          ) : (
            <div className="my-list">
              {myEquipments.map((item) => (
                <div key={item.id} className="my-list-item">
                  <div className="my-list-main">
                    <div className="my-list-title-row">
                      <strong>{item.equipmentName}</strong>
                      <span className="type-chip small">{item.equipmentType}</span>
                    </div>
                    <p>{item.description}</p>
                    <small className="muted-inline">
                      Equipment ID #{item.id} · ₹{Number(item.pricePerDay).toLocaleString("en-IN")} / day
                    </small>
                  </div>
                  <span className={`status-badge ${item.available ? "available" : "reserved"}`}>
                    {item.available ? (
                      <>
                        <CheckCircle2 size={13} /> Available
                      </>
                    ) : (
                      <>
                        <Clock size={13} /> Reserved
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
