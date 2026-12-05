import { useState, useEffect } from "react";

export default function GatewayModal({ open, currentUrl, onClose, onSave, onReset }) {
  const [url, setUrl] = useState(currentUrl);

  useEffect(() => {
    setUrl(currentUrl);
  }, [currentUrl, open]);

  if (!open) return null;

  function handleSubmit(e) {
    e.preventDefault();
    onSave(url);
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3>API Gateway URL</h3>
          <button className="icon-close" type="button" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>
        <p className="muted-text">
          Requests go through your Spring Cloud API Gateway (default port <code>8088</code>).
        </p>
        <form onSubmit={handleSubmit} className="stack-form">
          <label className="field">
            <span>Gateway Base URL</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="http://localhost:8088"
              required
            />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onReset}>
              Reset Default
            </button>
            <button type="submit" className="btn btn-primary">
              Save URL
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
