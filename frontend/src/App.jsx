import { useState, useCallback } from "react";
import Navbar from "./components/Navbar";
import GatewayModal from "./components/GatewayModal";
import ToastList from "./components/ToastList";
import AuthView from "./components/AuthView";
import MarketplaceView from "./components/MarketplaceView";
import LenderEquipmentView from "./components/LenderEquipmentView";
import BookingModal from "./components/BookingModal";
import BookingsView from "./components/BookingsView";
import { launchRazorpayCheckout } from "./utils/payment";
import {
  STORAGE_KEYS,
  getStoredSession,
  getGatewayBaseUrl,
  setGatewayBaseUrl,
  resetGatewayBaseUrl
} from "./utils/api";

export default function App() {
  const [session, setSession] = useState(() => getStoredSession());
  const [activeView, setActiveView] = useState("marketplace");
  const [selectedEquipment, setSelectedEquipment] = useState(null);
  const [payingBookingId, setPayingBookingId] = useState(null);
  const [bookingsRefreshCount, setBookingsRefreshCount] = useState(0);
  const [gatewayUrl, setGatewayUrl] = useState(() => getGatewayBaseUrl());
  const [gatewayModalOpen, setGatewayModalOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  function handleLoginSuccess() {
    setSession(getStoredSession());
    setActiveView("marketplace");
  }

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEYS.token);
    setSession(null);
    setSelectedEquipment(null);
    notify("Signed out.");
  }

  function handleSaveGateway(url) {
    const updated = setGatewayBaseUrl(url);
    setGatewayUrl(updated);
    setGatewayModalOpen(false);
    notify(`Gateway updated to ${updated}`);
  }

  function handleResetGateway() {
    const updated = resetGatewayBaseUrl();
    setGatewayUrl(updated);
    setGatewayModalOpen(false);
    notify(`Gateway reset to ${updated}`);
  }

  function handleBookingCreated() {
    setSelectedEquipment(null);
    setActiveView("bookings");
  }

  function handlePayBooking(booking) {
    setPayingBookingId(booking.id);
    launchRazorpayCheckout({
      booking,
      session,
      notify,
      onVerified: () => {
        setBookingsRefreshCount((c) => c + 1);
      },
      onDone: () => {
        setPayingBookingId(null);
      }
    });
  }

  return (
    <>
      <Navbar
        session={session}
        activeView={activeView}
        onNavigate={setActiveView}
        onLogout={handleLogout}
        gatewayUrl={gatewayUrl}
        onOpenGatewayModal={() => setGatewayModalOpen(true)}
      />

      {!session ? (
        <AuthView onLoginSuccess={handleLoginSuccess} notify={notify} />
      ) : activeView === "lender" && (session.role === "Lender" || session.role === "Admin") ? (
        <LenderEquipmentView session={session} notify={notify} />
      ) : activeView === "bookings" ? (
        <BookingsView
          onPayBooking={handlePayBooking}
          payingBookingId={payingBookingId}
          refreshTrigger={bookingsRefreshCount}
          onGoMarketplace={() => setActiveView("marketplace")}
          notify={notify}
        />
      ) : (
        <MarketplaceView
          session={session}
          onSelectEquipment={setSelectedEquipment}
          onGoToLender={() => setActiveView("lender")}
          notify={notify}
        />
      )}

      {selectedEquipment && (
        <BookingModal
          equipment={selectedEquipment}
          session={session}
          onClose={() => setSelectedEquipment(null)}
          onBookingCreated={handleBookingCreated}
          notify={notify}
        />
      )}

      <GatewayModal
        open={gatewayModalOpen}
        currentUrl={gatewayUrl}
        onClose={() => setGatewayModalOpen(false)}
        onSave={handleSaveGateway}
        onReset={handleResetGateway}
      />

      <ToastList toasts={toasts} />
    </>
  );
}
