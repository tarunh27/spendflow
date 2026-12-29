import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  checkWhatsappConnection,
  fetchCompanySettings,
  updateCompanySettings
} from '../api/client.js';

export function SettingsSection({ onToast }) {
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await fetchCompanySettings();
      setSettings(res.settings);
    } catch (err) {
      setError(err.message || 'Failed to load company settings');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function savePartial(patch, successMsg = 'Settings saved') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await updateCompanySettings(patch);
      setSettings(res.settings);
      setNotice(successMsg);
      if (onToast) onToast(successMsg);
    } catch (err) {
      setError(err.message || 'Failed to save settings');
    } finally {
      setBusy(false);
    }
  }

  async function handleWhatsappSubmit(e) {
    e.preventDefault();
    await savePartial(
      { whatsappProfile: settings.whatsappProfile },
      'Company WhatsApp Business profile saved.'
    );
  }

  async function handleCheckConnection() {
    setBusy(true);
    setError('');
    try {
      const res = await checkWhatsappConnection();
      setNotice(res.message);
      if (onToast) onToast(res.message);
    } catch (err) {
      setError(err.message || 'Connection check failed');
    } finally {
      setBusy(false);
    }
  }

  if (!settings) {
    return <p className="muted-text">Loading company settings...</p>;
  }

  const wp = settings.whatsappProfile || {};

  return (
    <>
      <div className="sf-page-head">
        <div>
          <h1>Integrations &amp; settings</h1>
          <p>Set up payment collection and customer communications for this company.</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && (
        <div className="alert alert-success">
          <CheckCircle2 size={15} /> {notice}
        </div>
      )}

      <div className="sf-grid sf-lower-grid">
        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Payment providers</h3>
            <span className="pill pill-primary">Setup</span>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-icon">R</div>
            <div className="sf-doc-main">
              <strong>Razorpay</strong>
              <span>Payment links, partial payments and payment status updates</span>
            </div>
            <button
              type="button"
              className="btn btn-small btn-soft"
              disabled={busy}
              onClick={() =>
                savePartial(
                  {
                    paymentProviders: {
                      ...settings.paymentProviders,
                      razorpayConnected: !settings.paymentProviders?.razorpayConnected
                    }
                  },
                  settings.paymentProviders?.razorpayConnected ? 'Razorpay disconnected' : 'Razorpay marked connected'
                )
              }
            >
              {settings.paymentProviders?.razorpayConnected ? 'Connected' : 'Connect'}
            </button>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-icon">P</div>
            <div className="sf-doc-main">
              <strong>PhonePe Payment Gateway</strong>
              <span>Checkout status updates; confirm partial-payment support for your account</span>
            </div>
            <button
              type="button"
              className="btn btn-small"
              disabled={busy}
              onClick={() =>
                savePartial(
                  {
                    paymentProviders: {
                      ...settings.paymentProviders,
                      phonePeConnected: !settings.paymentProviders?.phonePeConnected
                    }
                  },
                  settings.paymentProviders?.phonePeConnected ? 'PhonePe disconnected' : 'PhonePe marked connected'
                )
              }
            >
              {settings.paymentProviders?.phonePeConnected ? 'Connected' : 'Connect'}
            </button>
          </div>
          <div className="sf-notice" style={{ marginTop: 12 }}>
            <span>ⓘ</span>
            <span>Gateway payments appear as collected only after a verified provider event.</span>
          </div>
        </div>

        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Follow-up channels</h3>
            <span className={`pill ${wp.connected ? 'pill-success' : 'pill-warning'}`}>
              {wp.connected ? 'Connected' : 'Needs setup'}
            </span>
          </div>
          <div className="sf-doc-item">
            <div className="sf-channel wa">WA</div>
            <div className="sf-doc-main">
              <strong>WhatsApp Business</strong>
              <span>Approved templates and consent required for automated messages</span>
            </div>
          </div>
          <div className="sf-doc-item">
            <div className="sf-channel mail">✉</div>
            <div className="sf-doc-main">
              <strong>Email</strong>
              <span>Invoice, quote and payment reminders</span>
            </div>
            <button
              type="button"
              className="btn btn-small"
              disabled={busy}
              onClick={() =>
                savePartial({ emailProviderConfigured: !settings.emailProviderConfigured })
              }
            >
              {settings.emailProviderConfigured ? 'Configured' : 'Configure'}
            </button>
          </div>
        </div>

        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Company defaults</h3>
          </div>
          <div className="field" style={{ marginBottom: 10 }}>
            <label>Business name</label>
            <input
              type="text"
              value={settings.businessName || ''}
              onChange={(e) => setSettings((s) => ({ ...s, businessName: e.target.value }))}
            />
          </div>
          <div className="field" style={{ marginBottom: 10 }}>
            <label>Default currency</label>
            <select
              value={settings.defaultCurrency || 'INR'}
              onChange={(e) => setSettings((s) => ({ ...s, defaultCurrency: e.target.value }))}
            >
              <option value="INR">INR — Indian Rupee</option>
              <option value="USD">USD — US Dollar</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label>Default expense approval</label>
            <select
              value={settings.defaultExpenseApproval || 'Administrator only'}
              onChange={(e) => setSettings((s) => ({ ...s, defaultExpenseApproval: e.target.value }))}
            >
              <option value="Project manager, then accounts">Project manager, then accounts</option>
              <option value="Administrator only">Administrator only</option>
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-small"
            disabled={busy}
            onClick={() =>
              savePartial({
                businessName: settings.businessName,
                defaultCurrency: settings.defaultCurrency,
                defaultExpenseApproval: settings.defaultExpenseApproval
              })
            }
          >
            Save Defaults
          </button>
        </div>

        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Document checks</h3>
            <span className={`pill ${settings.receiptAmountCheckEnabled ? 'pill-success' : 'pill-warning'}`}>
              {settings.receiptAmountCheckEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-main">
              <strong>Receipt amount comparison</strong>
              <span>Flag amount mismatch for review</span>
            </div>
            <button
              type="button"
              className={`sf-toggle${settings.receiptAmountCheckEnabled ? ' on' : ''}`}
              onClick={() =>
                savePartial({ receiptAmountCheckEnabled: !settings.receiptAmountCheckEnabled })
              }
            />
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-main">
              <strong>Required receipt above (₹)</strong>
              <span>Set an amount threshold for proof</span>
            </div>
            <input
              type="number"
              min="0"
              style={{ width: 100 }}
              value={settings.receiptThresholdAmount ?? 500}
              onChange={(e) =>
                setSettings((s) => ({ ...s, receiptThresholdAmount: Number(e.target.value) || 0 }))
              }
              onBlur={() => savePartial({ receiptThresholdAmount: settings.receiptThresholdAmount })}
            />
          </div>
        </div>
      </div>

      <div className="sf-card sf-list-card" style={{ marginTop: 15 }}>
        <div className="sf-list-header">
          <h3>WhatsApp Business setup for this company</h3>
          <span className={`pill ${wp.connected ? 'pill-success' : 'pill-warning'}`}>
            {wp.connected ? 'Connected' : 'Not connected'}
          </span>
        </div>
        <div className="sf-setup-steps">
          <div className="sf-setup-step"><strong>Company profile</strong><span>Enter legal name, website, address and support contact.</span></div>
          <div className="sf-setup-step"><strong>Meta Business Portfolio</strong><span>Select or create the portfolio and complete verification.</span></div>
          <div className="sf-setup-step"><strong>WhatsApp account + number</strong><span>Select a WhatsApp Business Account and verify number.</span></div>
          <div className="sf-setup-step"><strong>Connect messaging API</strong><span>Use Meta Cloud API or an approved provider on the backend.</span></div>
          <div className="sf-setup-step"><strong>Templates + customer choice</strong><span>Prepare invoice, quote and payment templates; capture opt-in.</span></div>
          <div className="sf-setup-step"><strong>Webhook + test</strong><span>Configure an HTTPS webhook, test delivery, then enable automation.</span></div>
        </div>

        <form onSubmit={handleWhatsappSubmit}>
          <div className="module-form-grid">
            <div className="field">
              <label>Registered company name *</label>
              <input
                type="text"
                required
                value={wp.registeredCompanyName || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, registeredCompanyName: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>WhatsApp display name *</label>
              <input
                type="text"
                required
                value={wp.displayName || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, displayName: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Website</label>
              <input
                type="text"
                placeholder="https://company.example"
                value={wp.website || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, website: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Support email</label>
              <input
                type="email"
                placeholder="accounts@company.example"
                value={wp.supportEmail || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, supportEmail: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Business phone</label>
              <input
                type="text"
                placeholder="+91"
                value={wp.businessPhone || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, businessPhone: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>GSTIN (optional)</label>
              <input
                type="text"
                maxLength={15}
                value={wp.gstin || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, gstin: e.target.value.toUpperCase() }
                  }))
                }
              />
            </div>
            <div className="field field-span-2">
              <label>Registered business address</label>
              <input
                type="text"
                value={wp.businessAddress || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, businessAddress: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Meta Business Portfolio ID</label>
              <input
                type="text"
                placeholder="Added after connection"
                value={wp.metaPortfolioId || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, metaPortfolioId: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>WhatsApp Business Account ID</label>
              <input
                type="text"
                placeholder="Added after connection"
                value={wp.wabaId || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    whatsappProfile: { ...s.whatsappProfile, wabaId: e.target.value }
                  }))
                }
              />
            </div>
          </div>
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Save company profile
            </button>
            <button type="button" className="btn" disabled={busy} onClick={handleCheckConnection}>
              Check connection
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
