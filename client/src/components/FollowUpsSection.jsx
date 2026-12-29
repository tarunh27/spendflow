import { useCallback, useEffect, useState } from 'react';
import { Eye, Mail, MessageSquare, Plus, Send, X } from 'lucide-react';
import {
  createFollowUp,
  fetchCompanySettings,
  fetchFollowUps,
  sendFollowUp,
  updateCompanySettings
} from '../api/client.js';

export function FollowUpsSection({ customers = [], invoices = [], onToast }) {
  const [followups, setFollowups] = useState([]);
  const [channelFilter, setChannelFilter] = useState('all');
  const [automations, setAutomations] = useState({
    invoiceDueReminder: true,
    overduePaymentFollowUp: true,
    quoteResponseCheck: true,
    projectMilestoneUpdate: false
  });
  const [showNewModal, setShowNewModal] = useState(false);
  const [previewTarget, setPreviewTarget] = useState(null);
  const [form, setForm] = useState({
    customerName: '',
    referenceNumber: '',
    channel: 'WhatsApp',
    subject: 'Payment reminder for your invoice',
    message: '',
    status: 'Due'
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [fuRes, setRes] = await Promise.all([
        fetchFollowUps({ channel: channelFilter }),
        fetchCompanySettings().catch(() => ({ settings: null }))
      ]);
      setFollowups(fuRes.followups || []);
      if (setRes.settings?.automations) {
        setAutomations(setRes.settings.automations);
      }
    } catch (err) {
      setError(err.message || 'Failed to load follow-ups');
    } finally {
      setLoading(false);
    }
  }, [channelFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleAutomation(key) {
    const next = { ...automations, [key]: !automations[key] };
    setAutomations(next);
    try {
      await updateCompanySettings({ automations: next });
      if (onToast) onToast('Automation preference saved');
    } catch (err) {
      setAutomations(automations);
      setError(err.message || 'Failed to update automation');
    }
  }

  function openNewFollowUp(presetCustomer = '', presetRef = '') {
    const cust = presetCustomer || customers[0]?.name || '';
    const ref = presetRef || invoices[0]?.invoiceNumber || '';
    setForm({
      customerName: cust,
      referenceNumber: ref,
      channel: 'WhatsApp',
      subject: 'Payment reminder for your invoice',
      message: `Hello ${cust || 'there'},\n\nA quick reminder about ${ref || 'your pending invoice'}. Please let us know if you have already made the payment or need any details from us.\n\nThank you.`,
      status: 'Due'
    });
    setShowNewModal(true);
  }

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await createFollowUp(form);
      setShowNewModal(false);
      if (onToast) onToast('Follow-up created');
      await load();
    } catch (err) {
      setError(err.message || 'Failed to create follow-up');
    } finally {
      setBusy(false);
    }
  }

  async function handleSend(fu) {
    setBusy(true);
    setError('');
    try {
      await sendFollowUp(fu._id, {
        channel: fu.channel,
        subject: fu.subject,
        message: fu.message
      });
      setPreviewTarget(null);
      if (onToast) onToast(`Follow-up marked as sent via ${fu.channel}`);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to send follow-up');
    } finally {
      setBusy(false);
    }
  }

  const activeAutoCount = Object.values(automations).filter(Boolean).length;

  return (
    <>
      <div className="sf-page-head">
        <div>
          <h1>Follow-ups</h1>
          <p>Prepare and track customer reminders across WhatsApp and email.</p>
        </div>
        <div className="sf-head-buttons">
          <button type="button" className="btn btn-primary" onClick={() => openNewFollowUp()}>
            <Plus size={14} /> New follow-up
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="sf-grid sf-follow-grid">
        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Due and scheduled ({followups.length})</h3>
            <select
              className="select-mini"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
            >
              <option value="all">All channels</option>
              <option value="WhatsApp">WhatsApp</option>
              <option value="Email">Email</option>
            </select>
          </div>

          {!loading && followups.length === 0 ? (
            <p className="muted-text">No follow-ups scheduled yet. Click "+ New follow-up" to create one.</p>
          ) : (
            followups.map((f) => (
              <div key={f._id} className="sf-doc-item">
                <div className={`sf-channel ${f.channel === 'WhatsApp' ? 'wa' : 'mail'}`}>
                  {f.channel === 'WhatsApp' ? <MessageSquare size={14} /> : <Mail size={14} />}
                </div>
                <div className="sf-doc-main">
                  <strong>
                    {f.customerName}{' '}
                    <span
                      className={`pill ${
                        f.status === 'Sent'
                          ? 'pill-success'
                          : f.status === 'Overdue'
                            ? 'pill-danger'
                            : 'pill-warning'
                      }`}
                    >
                      {f.status}
                    </span>
                  </strong>
                  <span>
                    {f.referenceNumber ? `${f.referenceNumber} • ` : ''}
                    {f.description || f.message.slice(0, 80)}
                  </span>
                </div>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => setPreviewTarget({ ...f })}
                  >
                    <Eye size={13} /> Preview
                  </button>
                  {f.status !== 'Sent' && (
                    <button
                      type="button"
                      className="btn btn-small btn-soft"
                      disabled={busy}
                      onClick={() => handleSend(f)}
                    >
                      <Send size={13} /> Send
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Automated sequences</h3>
            <span className="pill pill-success">{activeAutoCount} active</span>
          </div>

          <div className="sf-automation">
            <div className="sf-automation-top">
              <strong>Invoice due reminder</strong>
              <button
                type="button"
                className={`sf-toggle${automations.invoiceDueReminder ? ' on' : ''}`}
                aria-label="Toggle invoice reminder"
                onClick={() => toggleAutomation('invoiceDueReminder')}
              />
            </div>
            <p>Email 3 days before due; WhatsApp on due date if still unpaid.</p>
          </div>

          <div className="sf-automation">
            <div className="sf-automation-top">
              <strong>Overdue payment follow-up</strong>
              <button
                type="button"
                className={`sf-toggle${automations.overduePaymentFollowUp ? ' on' : ''}`}
                aria-label="Toggle overdue reminder"
                onClick={() => toggleAutomation('overduePaymentFollowUp')}
              />
            </div>
            <p>Send a polite reminder 3 days after the due date. Stop after a payment is recorded.</p>
          </div>

          <div className="sf-automation">
            <div className="sf-automation-top">
              <strong>Quote response check</strong>
              <button
                type="button"
                className={`sf-toggle${automations.quoteResponseCheck ? ' on' : ''}`}
                aria-label="Toggle quote follow-up"
                onClick={() => toggleAutomation('quoteResponseCheck')}
              />
            </div>
            <p>Ask whether the customer needs a revision after 4 days.</p>
          </div>

          <div className="sf-automation">
            <div className="sf-automation-top">
              <strong>Project milestone update</strong>
              <button
                type="button"
                className={`sf-toggle${automations.projectMilestoneUpdate ? ' on' : ''}`}
                aria-label="Toggle milestone update"
                onClick={() => toggleAutomation('projectMilestoneUpdate')}
              />
            </div>
            <p>Optional customer email when a milestone invoice is issued.</p>
          </div>

          <div className="sf-notice" style={{ marginTop: 13 }}>
            <span>ⓘ</span>
            <span>
              Live WhatsApp delivery requires connecting your WhatsApp Business API credentials in Integrations &amp; Settings.
            </span>
          </div>
        </div>
      </div>

      {showNewModal && (
        <div className="sf-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowNewModal(false)}>
          <div className="sf-modal">
            <div className="sf-modal-head">
              <h2>New customer follow-up</h2>
              <button type="button" className="btn btn-small" onClick={() => setShowNewModal(false)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="sf-modal-body">
                <div className="module-form-grid">
                  <div className="field">
                    <label>Channel</label>
                    <select value={form.channel} onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))}>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Customer *</label>
                    <input
                      type="text"
                      required
                      list="fu-customers"
                      value={form.customerName}
                      onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))}
                    />
                    <datalist id="fu-customers">
                      {customers.map((c) => (
                        <option key={c._id} value={c.name} />
                      ))}
                    </datalist>
                  </div>
                  <div className="field">
                    <label>Reference (Invoice / Quote #)</label>
                    <input
                      type="text"
                      value={form.referenceNumber}
                      onChange={(e) => setForm((f) => ({ ...f, referenceNumber: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label>Status</label>
                    <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                      <option value="Due">Due</option>
                      <option value="Scheduled">Scheduled</option>
                      <option value="Overdue">Overdue</option>
                      <option value="Draft">Draft</option>
                    </select>
                  </div>
                  {form.channel === 'Email' && (
                    <div className="field field-span-2">
                      <label>Subject</label>
                      <input
                        type="text"
                        value={form.subject}
                        onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                      />
                    </div>
                  )}
                  <div className="field field-span-2">
                    <label>Message *</label>
                    <textarea
                      rows={4}
                      required
                      value={form.message}
                      onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
              <div className="sf-modal-foot">
                <button type="button" className="btn" onClick={() => setShowNewModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Saving...' : 'Save follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewTarget && (
        <div className="sf-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setPreviewTarget(null)}>
          <div className="sf-modal">
            <div className="sf-modal-head">
              <h2>{previewTarget.channel} Message Preview</h2>
              <button type="button" className="btn btn-small" onClick={() => setPreviewTarget(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="sf-modal-body">
              <div className="module-form-grid">
                <div className="field">
                  <label>Channel</label>
                  <select
                    value={previewTarget.channel}
                    onChange={(e) => setPreviewTarget((p) => ({ ...p, channel: e.target.value }))}
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Email">Email</option>
                  </select>
                </div>
                <div className="field">
                  <label>Customer</label>
                  <input type="text" readOnly value={previewTarget.customerName} />
                </div>
                {previewTarget.channel === 'Email' && (
                  <div className="field field-span-2">
                    <label>Subject</label>
                    <input
                      type="text"
                      value={previewTarget.subject || ''}
                      onChange={(e) => setPreviewTarget((p) => ({ ...p, subject: e.target.value }))}
                    />
                  </div>
                )}
                <div className="field field-span-2">
                  <label>Message</label>
                  <textarea
                    rows={5}
                    value={previewTarget.message}
                    onChange={(e) => setPreviewTarget((p) => ({ ...p, message: e.target.value }))}
                  />
                </div>
              </div>
            </div>
            <div className="sf-modal-foot">
              <button type="button" className="btn" onClick={() => setPreviewTarget(null)}>Close</button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleSend(previewTarget)}>
                <Send size={13} /> Mark as Sent
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
