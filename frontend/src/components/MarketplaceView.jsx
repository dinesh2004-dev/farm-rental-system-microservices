import { useState, useEffect, useMemo } from "react";
import {
  Search,
  RefreshCw,
  Tractor,
  Wheat,
  Wrench,
  Sprout,
  Droplets,
  Plane,
  CheckCircle2,
  Clock
} from "lucide-react";
import { apiRequest } from "../utils/api";

const EQUIPMENT_TYPES = ["All", "Tractor", "Harvester", "Plow", "Seeder", "Sprayer", "Drone"];

function TypeIcon({ type }) {
  switch (type) {
    case "Tractor":
      return <Tractor size={20} />;
    case "Harvester":
      return <Wheat size={20} />;
    case "Plow":
      return <Wrench size={20} />;
    case "Seeder":
      return <Sprout size={20} />;
    case "Sprayer":
      return <Droplets size={20} />;
    case "Drone":
      return <Plane size={20} />;
    default:
      return <Tractor size={20} />;
  }
}

export default function MarketplaceView({ session, onSelectEquipment, onGoToLender, notify }) {
  const [equipments, setEquipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState("All");
  const [availableOnly, setAvailableOnly] = useState(false);

  async function loadEquipments() {
    setLoading(true);
    try {
      const data = await apiRequest("/api/equipments");
      setEquipments(Array.isArray(data) ? data : []);
    } catch (err) {
      notify(err.message || "Failed to load equipment catalog", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEquipments();
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return equipments.filter((item) => {
      if (selectedType !== "All" && item.equipmentType !== selectedType) return false;
      if (availableOnly && !item.available) return false;
      if (!query) return true;
      return (
        (item.equipmentName || "").toLowerCase().includes(query) ||
        (item.description || "").toLowerCase().includes(query) ||
        String(item.id || "").includes(query)
      );
    });
  }, [equipments, search, selectedType, availableOnly]);

  const availableCount = equipments.filter((e) => e.available).length;
  const isLenderOrAdmin = session?.role === "Lender" || session?.role === "Admin";

  return (
    <main className="dashboard-section">
      <div className="container">
        {/* Top Welcome & Stats Banner */}
        <div className="welcome-banner">
          <div>
            <span className="banner-tag">AgriRent Marketplace</span>
            <h2>Browse Farm Machinery</h2>
            <p>
              Find tractors, harvesters, seeders, and drones ready for your next field operation.
            </p>
          </div>
          <div className="session-summary">
            <div className="summary-chip">
              <small>Total Fleet</small>
              <strong>{equipments.length}</strong>
            </div>
            <div className="summary-chip">
              <small>Available Now</small>
              <strong>{availableCount}</strong>
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="toolbar-card">
          <div className="toolbar-top">
            <div className="search-box">
              <Search size={17} className="search-icon" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by equipment name, description, or ID..."
              />
            </div>

            <div className="toolbar-actions">
              <label className="checkbox-pill">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                />
                <span>Available only</span>
              </label>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={loadEquipments}
                disabled={loading}
              >
                <RefreshCw size={14} className={loading ? "spin" : ""} />
                Refresh
              </button>

              {isLenderOrAdmin && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onGoToLender}>
                  + List Equipment
                </button>
              )}
            </div>
          </div>

          <div className="filter-pills" role="group" aria-label="Filter by equipment type">
            {EQUIPMENT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={`filter-pill ${selectedType === type ? "active" : ""}`}
                onClick={() => setSelectedType(type)}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        {/* Equipment Grid */}
        {loading ? (
          <div className="empty-state">
            <p>Loading farm equipment from catalog...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <h3>No equipment matched</h3>
            <p>
              {equipments.length === 0
                ? "No equipment has been listed yet. Sign in as a Lender to add the first machine!"
                : "Try clearing your search or switching category filters."}
            </p>
          </div>
        ) : (
          <div className="equipment-grid">
            {filtered.map((item) => (
              <article key={item.id} className="equipment-card">
                <div className="equipment-card-head">
                  <span className="type-chip">
                    <TypeIcon type={item.equipmentType} />
                    {item.equipmentType}
                  </span>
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

                <h3 className="equipment-title">{item.equipmentName}</h3>
                <p className="equipment-desc">{item.description}</p>

                <div className="equipment-meta">
                  <span>ID #{item.id}</span>
                  <span>Owner #{item.ownerId}</span>
                </div>

                <div className="equipment-card-foot">
                  <div className="price-block">
                    <strong>₹{Number(item.pricePerDay).toLocaleString("en-IN")}</strong>
                    <span>/ day</span>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!item.available}
                    onClick={() => onSelectEquipment(item)}
                  >
                    {item.available ? "Book Equipment" : "Unavailable"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
