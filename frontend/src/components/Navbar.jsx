import { Sprout, LogOut, Settings } from "lucide-react";

export default function Navbar({
  session,
  activeView,
  onNavigate,
  onLogout,
  gatewayUrl,
  onOpenGatewayModal
}) {
  const isLenderOrAdmin = session?.role === "Lender" || session?.role === "Admin";

  return (
    <header className="navbar">
      <div className="container nav-inner">
        <button className="brand" type="button" onClick={() => onNavigate("marketplace")}>
          <span className="brand-icon" aria-hidden="true">
            <Sprout size={21} />
          </span>
          <span className="brand-text">
            Agri<span>Rent</span>
          </span>
        </button>

        {session && (
          <nav className="nav-links" aria-label="Primary">
            <button
              type="button"
              className={`nav-link ${activeView === "marketplace" ? "active" : ""}`}
              onClick={() => onNavigate("marketplace")}
            >
              Marketplace
            </button>
            <button
              type="button"
              className={`nav-link ${activeView === "bookings" ? "active" : ""}`}
              onClick={() => onNavigate("bookings")}
            >
              My Bookings
            </button>
            {isLenderOrAdmin && (
              <button
                type="button"
                className={`nav-link ${activeView === "lender" ? "active" : ""}`}
                onClick={() => onNavigate("lender")}
              >
                Add Equipment
              </button>
            )}
          </nav>
        )}

        <div className="nav-actions">
          {session && (
            <div className="user-pill">
              <span className="role-badge">{session.role}</span>
              <span className="user-email">{session.email}</span>
              <button className="btn btn-ghost btn-sm" type="button" onClick={onLogout}>
                <LogOut size={14} />
                Logout
              </button>
            </div>
          )}

          <button
            className="btn btn-outline btn-sm"
            type="button"
            onClick={onOpenGatewayModal}
            title="Configure API Gateway URL"
          >
            <Settings size={14} />
            API: {gatewayUrl.replace(/^https?:\/\//, "")}
          </button>
        </div>
      </div>
    </header>
  );
}
