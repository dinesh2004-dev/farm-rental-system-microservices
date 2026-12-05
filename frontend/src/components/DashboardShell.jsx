export default function DashboardShell({ session }) {
  return (
    <main className="dashboard-section">
      <div className="container">
        <div className="welcome-banner">
          <div>
            <span className="banner-tag">Step 1 Complete — Signed In</span>
            <h2>Welcome, {session.email}</h2>
            <p>
              Your React + Vite session is active. Ready for Step 2 (Equipment Marketplace &amp;
              Lender Listings).
            </p>
          </div>
          <div className="session-summary">
            <div className="summary-chip">
              <small>User ID</small>
              <strong>{session.userId}</strong>
            </div>
            <div className="summary-chip">
              <small>Role</small>
              <strong>{session.role}</strong>
            </div>
          </div>
        </div>

        <div className="step-preview-grid">
          <div className="preview-card active-step">
            <span className="step-pill">Step 1 ✓</span>
            <h3>Authentication &amp; Green Theme</h3>
            <p>Sign Up, Sign In, JWT decoding, and role-aware React navbar are live.</p>
          </div>
          <div className="preview-card">
            <span className="step-pill muted">Step 2 (Next)</span>
            <h3>Equipment Marketplace</h3>
            <p>Browse equipment cards, filter by type, and add new machinery as a Lender.</p>
          </div>
          <div className="preview-card">
            <span className="step-pill muted">Step 3</span>
            <h3>Booking &amp; Cost Calculator</h3>
            <p>Pick start/end dates, preview total price, and reserve equipment.</p>
          </div>
          <div className="preview-card">
            <span className="step-pill muted">Step 4</span>
            <h3>Razorpay Checkout</h3>
            <p>Pay approved bookings and verify signatures smoothly.</p>
          </div>
        </div>
      </div>
    </main>
  );
}
