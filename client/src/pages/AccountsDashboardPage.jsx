import { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  FileClock,
  FileText,
  LayoutDashboard,
  Receipt,
  Users,
  WalletCards
} from 'lucide-react';
import {
  fetchCustomers,
  fetchInvoiceDetail,
  fetchInvoices,
  fetchQuotations
} from '../api/client.js';
import { CustomerManagerSection } from '../components/CustomerManagerSection.jsx';
import { InvoiceManagerSection } from '../components/InvoiceManagerSection.jsx';
import { QuotationManagerSection } from '../components/QuotationManagerSection.jsx';
import { TemplateManagerSection } from '../components/TemplateManagerSection.jsx';
import { formatCurrency, formatDateTime } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { DashboardSidebar } from '../components/DashboardSidebar.jsx';
import { DashboardEmptyState, DashboardLoading, MiniBarChart, StatCard } from '../components/DashboardWidgets.jsx';

const SECTIONS = [
  { label: 'Overview', items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { label: 'Customers', items: [{ id: 'customers', label: 'Customer Management', icon: Users }] },
  {
    label: 'Sales Documents',
    items: [
      { id: 'quotations', label: 'Quotations', icon: FileText },
      { id: 'invoices', label: 'Invoices', icon: Receipt }
    ]
  },
  {
    label: 'Payments',
    items: [{ id: 'payments', label: 'Payment Records', icon: CreditCard }]
  },
  {
    label: 'Documents',
    items: [
      { id: 'templates', label: 'Document Templates', icon: WalletCards },
      { id: 'history', label: 'Document History', icon: FileClock }
    ]
  }
];

function DocumentHistorySection() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetchQuotations(), fetchInvoices()])
      .then(([quotationData, invoiceData]) => {
        if (!active) return;
        const quotations = (quotationData.quotations || []).map((document) => ({
          ...document,
          type: 'Quotation',
          number: document.quotationNumber
        }));
        const invoices = (invoiceData.invoices || []).map((document) => ({
          ...document,
          type: 'Invoice',
          number: document.invoiceNumber
        }));
        setDocuments(
          [...quotations, ...invoices].sort(
            (a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)
          )
        );
      })
      .catch((err) => setError(err.message || 'Failed to load document history'))
      .finally(() => setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title"><FileText size={18} /> Document History</h2>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {loading ? <p className="muted-text">Loading document history...</p> : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Type / Number</th><th>Customer</th><th>Status</th><th>Total</th><th>Versions</th><th>Deliveries</th><th>Last Updated</th></tr>
            </thead>
            <tbody>
              {documents.map((document) => (
                <tr key={`${document.type}-${document._id}`}>
                  <td><strong>{document.type}: {document.number}</strong></td>
                  <td>{document.customerSnapshot?.name || document.customerId?.name || '—'}</td>
                  <td>{String(document.status || '').replace(/_/g, ' ')}</td>
                  <td>{formatCurrency(document.grandTotal, document.currency)}</td>
                  <td>{document.documentVersions?.length || 0}</td>
                  <td>{document.deliveryHistory?.length || 0}</td>
                  <td>{formatDateTime(document.updatedAt || document.createdAt)}</td>
                </tr>
              ))}
              {documents.length === 0 && <tr><td colSpan="7">No documents recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PaymentsSection() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchInvoices()
      .then(async ({ invoices = [] }) => {
        const details = await Promise.all(invoices.map((invoice) => fetchInvoiceDetail(invoice._id)));
        if (!active) return;
        setRows(details.flatMap((detail) =>
          (detail.payments || []).map((payment) => ({
            ...payment,
            invoiceNumber: detail.invoice?.invoiceNumber,
            customerName: detail.invoice?.customerSnapshot?.name,
            currency: detail.invoice?.currency
          }))
        ));
      })
      .catch((err) => setError(err.message || 'Failed to load payment records'))
      .finally(() => setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title"><Receipt size={18} /> Payment Records</h2>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {loading ? <p className="muted-text">Loading payment records...</p> : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Amount</th><th>Method</th><th>Reference</th><th>Recorded By</th></tr>
            </thead>
            <tbody>
              {rows.map((payment) => (
                <tr key={payment._id}>
                  <td>{payment.invoiceNumber || '—'}</td>
                  <td>{payment.customerName || '—'}</td>
                  <td>{formatDateTime(payment.paymentDate)}</td>
                  <td>{formatCurrency(payment.amount, payment.currency)}</td>
                  <td>{payment.paymentMethod || '—'}</td>
                  <td>{payment.referenceNumber || '—'}</td>
                  <td>{payment.recordedBy?.name || payment.recordedBy?.email || '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan="7">No payments have been recorded.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function AccountsDashboardPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshSignal, setRefreshSignal] = useState(0);

  const loadMetrics = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [customerData, quotationData, invoiceData] = await Promise.all([
        fetchCustomers(),
        fetchQuotations(),
        fetchInvoices()
      ]);
      const customers = customerData.customers || [];
      const quotations = quotationData.quotations || [];
      const invoices = invoiceData.invoices || [];
      const documents = [...quotations, ...invoices];
      const recentFirst = (left, right) =>
        new Date(right.updatedAt || right.createdAt || 0) - new Date(left.updatedAt || left.createdAt || 0);
      const now = new Date();
      const invoiceTrend = Array.from({ length: 6 }, (_value, index) => {
        const month = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
        const monthInvoices = invoices.filter((invoice) => {
          const date = new Date(invoice.invoiceDate || invoice.createdAt);
          return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
        });
        return {
          label: month.toLocaleDateString('en-IN', { month: 'short' }),
          value: monthInvoices.reduce((sum, invoice) => sum + (Number(invoice.grandTotal) || 0), 0)
        };
      });
      const quoteStatuses = [
        ['Draft', 'draft'],
        ['Pending review', 'pending_approval'],
        ['Approved', 'approved'],
        ['Rejected', 'rejected']
      ];
      setMetrics({
        customers: customers.length,
        quotations: quotations.length,
        invoices: invoices.length,
        pendingQuotations: quotations.filter((document) => document.status === 'pending_approval').length,
        pendingQuotationValue: quotations
          .filter((document) => document.status === 'pending_approval')
          .reduce((sum, document) => sum + (Number(document.grandTotal) || 0), 0),
        pendingInvoices: invoices.filter((document) => document.status === 'pending_approval').length,
        pendingInvoiceValue: invoices
          .filter((document) => document.status === 'pending_approval')
          .reduce((sum, document) => sum + (Number(document.grandTotal) || 0), 0),
        awaitingReview: documents.filter((document) => document.status === 'pending_approval').length,
        outstanding: invoices.reduce((sum, invoice) => sum + (Number(invoice.outstandingAmount) || 0), 0),
        paymentsReceived: invoices.reduce((sum, invoice) => sum + (Number(invoice.amountReceived) || 0), 0),
        invoiceTrend,
        quotationStatus: quoteStatuses.map(([label, status]) => ({
          label,
          value: quotations.filter((quotation) => quotation.status === status).length
        })),
        recentCustomers: [...customers].sort(recentFirst).slice(0, 5),
        recentQuotations: [...quotations].sort(recentFirst).slice(0, 5),
        recentInvoices: [...invoices].sort(recentFirst).slice(0, 5),
        outstandingInvoices: invoices
          .filter((invoice) => Number(invoice.outstandingAmount) > 0)
          .sort((left, right) => (Number(right.outstandingAmount) || 0) - (Number(left.outstandingAmount) || 0))
          .slice(0, 5)
      });
    } catch (err) {
      setError(err.message || 'Failed to load Accounts dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics, refreshSignal]);

  function handleChanged() {
    setRefreshSignal((value) => value + 1);
  }

  const pageTitle = SECTIONS.flatMap((section) => section.items).find((item) => item.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="portal-dashboard-layout">
      <DashboardSidebar sections={SECTIONS} activeItem={activeTab} onSelect={setActiveTab} user={user} />
      <div className="portal-dashboard-content">
        <header className="dashboard-page-heading">
          <div>
            <p className="dashboard-breadcrumb">Accounts workspace <span>/</span> {pageTitle}</p>
            <h1>{activeTab === 'dashboard' ? `Good day, ${user?.name || 'Accounts'}` : pageTitle}</h1>
            <p>{activeTab === 'dashboard' ? 'Manage customers, sales documents, and receivables from one place.' : `Manage your ${pageTitle.toLowerCase()} with SpendFlow.`}</p>
          </div>
          <span className="portal-role-badge">{user?.department || 'Accounts'}</span>
        </header>

        {activeTab === 'dashboard' && (
          <>
            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            {loading ? <DashboardLoading label="Loading Accounts overview..." /> : error ? null : metrics && (
              <>
                <div className="dashboard-stat-grid">
                  <StatCard label="Total Customers" value={metrics.customers} icon={Users} />
                  <StatCard label="Total Quotations" value={metrics.quotations} icon={FileText} tone="blue" />
                  <StatCard label="Pending Quotations" value={metrics.pendingQuotations} icon={FileClock} tone="amber" footnote={formatCurrency(metrics.pendingQuotationValue)} />
                  <StatCard label="Total Invoices" value={metrics.invoices} icon={Receipt} tone="blue" />
                  <StatCard label="Outstanding Balance" value={formatCurrency(metrics.outstanding)} icon={WalletCards} tone="rose" />
                  <StatCard label="Payments Received" value={formatCurrency(metrics.paymentsReceived)} icon={CreditCard} tone="green" />
                </div>

                <div className="dashboard-chart-grid">
                  <MiniBarChart
                    title="Invoice activity"
                    description="Invoice totals for the last six months"
                    data={metrics.invoiceTrend}
                    formatValue={formatCurrency}
                  />
                  <MiniBarChart
                    title="Quotation pipeline"
                    description="Current quotations by workflow status"
                    data={metrics.quotationStatus}
                    formatValue={(value) => value}
                  />
                </div>

                <div className="dashboard-activity-grid">
                  <section className="dashboard-panel">
                    <div className="dashboard-panel-heading"><h2>Recent Customers</h2><span>{metrics.recentCustomers.length}</span></div>
                    {metrics.recentCustomers.length ? (
                      <div className="dashboard-activity-list">
                        {metrics.recentCustomers.map((customer) => (
                          <div className="dashboard-activity-row" key={customer._id}>
                            <span className="activity-avatar">{(customer.name || 'C').slice(0, 1).toUpperCase()}</span>
                            <span className="dashboard-activity-copy"><strong>{customer.name}</strong><small>{customer.email || customer.code || 'Customer'}</small></span>
                          </div>
                        ))}
                      </div>
                    ) : <DashboardEmptyState title="No customers yet" description="Customers added in Customer Management will appear here." />}
                  </section>
                  <section className="dashboard-panel">
                    <div className="dashboard-panel-heading"><h2>Recent Quotations</h2><span>{metrics.recentQuotations.length}</span></div>
                    {metrics.recentQuotations.length ? (
                      <div className="dashboard-activity-list">
                        {metrics.recentQuotations.map((quotation) => (
                          <div className="dashboard-activity-row" key={quotation._id}>
                            <span className="activity-icon"><FileText size={16} /></span>
                            <span className="dashboard-activity-copy"><strong>{quotation.quotationNumber}</strong><small>{quotation.customerSnapshot?.name || quotation.customerId?.name || 'Customer'} · {String(quotation.status || '').replace(/_/g, ' ')}</small></span>
                            <strong className="activity-amount">{formatCurrency(quotation.grandTotal, quotation.currency)}</strong>
                          </div>
                        ))}
                      </div>
                    ) : <DashboardEmptyState title="No quotations yet" description="Your quotation activity will appear here." />}
                  </section>
                  <section className="dashboard-panel">
                    <div className="dashboard-panel-heading"><h2>Outstanding Payments</h2><span>{metrics.outstandingInvoices.length}</span></div>
                    {metrics.outstandingInvoices.length ? (
                      <div className="dashboard-activity-list">
                        {metrics.outstandingInvoices.map((invoice) => (
                          <div className="dashboard-activity-row" key={invoice._id}>
                            <span className="activity-icon"><Receipt size={16} /></span>
                            <span className="dashboard-activity-copy"><strong>{invoice.invoiceNumber}</strong><small>{invoice.customerSnapshot?.name || invoice.customerId?.name || 'Customer'}</small></span>
                            <strong className="activity-amount">{formatCurrency(invoice.outstandingAmount, invoice.currency)}</strong>
                          </div>
                        ))}
                      </div>
                    ) : <DashboardEmptyState title="All caught up" description="No invoices currently have an outstanding balance." />}
                  </section>
                </div>
              </>
            )}
          </>
        )}
        {activeTab === 'customers' && <CustomerManagerSection onChanged={handleChanged} />}
        {activeTab === 'quotations' && <QuotationManagerSection onChanged={handleChanged} />}
        {activeTab === 'invoices' && <InvoiceManagerSection refreshSignal={refreshSignal} onChanged={handleChanged} />}
        {activeTab === 'payments' && <PaymentsSection />}
        {activeTab === 'templates' && <TemplateManagerSection isAdmin={false} />}
        {activeTab === 'history' && <DocumentHistorySection />}
      </div>
    </div>
  );
}
