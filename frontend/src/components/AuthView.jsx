import { useState } from "react";
import { Tractor, ShieldCheck, Zap, Wheat, MapPin } from "lucide-react";
import { apiRequest, STORAGE_KEYS } from "../utils/api";

export default function AuthView({ onLoginSuccess, notify }) {
  const [mode, setMode] = useState("login");
  const [loading, setLoading] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [regForm, setRegForm] = useState({
    name: "",
    phoneNumber: "",
    email: "",
    password: "",
    role: "Renter",
    address: "",
    latitude: "17.9689",
    longitude: "79.5941"
  });

  function updateRegField(key, value) {
    setRegForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const token = await apiRequest("/api/auth/login", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword
        })
      });

      if (!token || typeof token !== "string" || token.split(".").length !== 3) {
        throw new Error("Invalid JWT token received from server.");
      }

      localStorage.setItem(STORAGE_KEYS.token, token.trim());
      notify("Signed in successfully!");
      onLoginSuccess();
    } catch (err) {
      notify(err.message || "Login failed", "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    const cleanPhone = regForm.phoneNumber.replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      notify("Please enter a 10-digit mobile number (without +91).", "error");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: regForm.name.trim(),
        email: regForm.email.trim(),
        password: regForm.password,
        role: regForm.role,
        phoneNumber: cleanPhone,
        address: regForm.address.trim(),
        latitude: Number(regForm.latitude),
        longitude: Number(regForm.longitude)
      };

      const message = await apiRequest("/users/save", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify(payload)
      });

      notify(typeof message === "string" ? message : "Account created! Please sign in.");
      setLoginEmail(payload.email);
      setLoginPassword("");
      setMode("login");
    } catch (err) {
      notify(err.message || "Registration failed", "error");
    } finally {
      setLoading(false);
    }
  }

  function handleDetectLocation() {
    if (!navigator.geolocation) {
      notify("Geolocation is not supported by your browser.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updateRegField("latitude", pos.coords.latitude.toFixed(6));
        updateRegField("longitude", pos.coords.longitude.toFixed(6));
        notify("Coordinates updated from your GPS location.");
      },
      () => {
        notify("Could not access GPS location. Enter coordinates manually.", "error");
      }
    );
  }

  return (
    <main className="hero-section">
      <div className="container hero-grid">
        <section className="hero-copy">
          <div className="hero-eyebrow">
            <span className="dot" />
            Smart Agricultural Equipment Sharing
          </div>
          <h1>Rent heavy farm machinery when your fields need it.</h1>
          <p className="hero-subtitle">
            Connect directly with local equipment owners for tractors, harvesters, seeders, and spray
            drones—with instant booking confirmation and secure Razorpay escrow payments.
          </p>

          <div className="feature-highlights">
            <div className="highlight-item">
              <div className="highlight-icon">
                <Tractor size={21} />
              </div>
              <div>
                <strong>Verified Fleet</strong>
                <span>Tractors, harvesters, plows &amp; drones</span>
              </div>
            </div>
            <div className="highlight-item">
              <div className="highlight-icon">
                <Zap size={21} />
              </div>
              <div>
                <strong>Instant Reservation</strong>
                <span>Event-driven availability locking via Kafka</span>
              </div>
            </div>
            <div className="highlight-item">
              <div className="highlight-icon">
                <ShieldCheck size={21} />
              </div>
              <div>
                <strong>Secure Checkout</strong>
                <span>Razorpay order &amp; signature verification</span>
              </div>
            </div>
          </div>
        </section>

        <section className="auth-card" aria-label="Account Access">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => setMode("login")}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => setMode("register")}
            >
              Create Account
            </button>
          </div>

          {mode === "login" ? (
            <form onSubmit={handleLogin} className="stack-form">
              <div className="form-intro">
                <h2>Welcome back</h2>
                <p>Sign in with your AgriRent email and password.</p>
              </div>

              <label className="field">
                <span>Email Address</span>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="farmer@example.com"
                  required
                />
              </label>

              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </label>

              <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign In to AgriRent"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="stack-form">
              <div className="form-intro">
                <h2>Join AgriRent</h2>
                <p>Choose whether you want to rent machinery or list your equipment.</p>
              </div>

              <div className="role-selector" role="radiogroup" aria-label="Account role">
                <label className="role-option">
                  <input
                    type="radio"
                    name="registerRole"
                    value="Renter"
                    checked={regForm.role === "Renter"}
                    onChange={(e) => updateRegField("role", e.target.value)}
                  />
                  <div className="role-card">
                    <Wheat size={20} className="role-icon" />
                    <strong>Renter</strong>
                    <small>Book &amp; pay for equipment</small>
                  </div>
                </label>
                <label className="role-option">
                  <input
                    type="radio"
                    name="registerRole"
                    value="Lender"
                    checked={regForm.role === "Lender"}
                    onChange={(e) => updateRegField("role", e.target.value)}
                  />
                  <div className="role-card">
                    <Tractor size={20} className="role-icon" />
                    <strong>Lender</strong>
                    <small>List &amp; rent out machinery</small>
                  </div>
                </label>
              </div>

              <div className="two-col">
                <label className="field">
                  <span>Full Name</span>
                  <input
                    type="text"
                    value={regForm.name}
                    onChange={(e) => updateRegField("name", e.target.value)}
                    placeholder="Ramesh Kumar"
                    required
                  />
                </label>
                <label className="field">
                  <span>Phone Number (10 digits)</span>
                  <input
                    type="tel"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    title="Enter a 10-digit mobile number without +91"
                    value={regForm.phoneNumber}
                    onChange={(e) => updateRegField("phoneNumber", e.target.value)}
                    placeholder="9876543210"
                    required
                  />
                </label>
              </div>

              <label className="field">
                <span>Email Address</span>
                <input
                  type="email"
                  value={regForm.email}
                  onChange={(e) => updateRegField("email", e.target.value)}
                  placeholder="ramesh@farm.com"
                  required
                />
              </label>

              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  minLength={4}
                  value={regForm.password}
                  onChange={(e) => updateRegField("password", e.target.value)}
                  placeholder="Create a strong password"
                  required
                />
              </label>

              <label className="field">
                <span>Farm / Village Address</span>
                <input
                  type="text"
                  value={regForm.address}
                  onChange={(e) => updateRegField("address", e.target.value)}
                  placeholder="Warangal, Telangana"
                  required
                />
              </label>

              <div className="coords-row">
                <label className="field">
                  <span>Latitude</span>
                  <input
                    type="number"
                    step="any"
                    value={regForm.latitude}
                    onChange={(e) => updateRegField("latitude", e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  <span>Longitude</span>
                  <input
                    type="number"
                    step="any"
                    value={regForm.longitude}
                    onChange={(e) => updateRegField("longitude", e.target.value)}
                    required
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-outline btn-locate"
                  onClick={handleDetectLocation}
                  title="Use browser GPS"
                >
                  <MapPin size={15} />
                  Locate
                </button>
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                {loading ? "Creating account..." : "Create Free Account"}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
