import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { CreditCard, IndianRupee, Clock, CheckCircle2 } from 'lucide-react';

export default function PaymentManagementPage() {
  const queryClient = useQueryClient();
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);

  // Fetch unpaid / partially paid invoices
  const { data: invoicesData } = useQuery({
    queryKey: ['unpaidInvoices'],
    queryFn: () =>
      api.get('/billing/invoices?limit=100').then((res) => {
        return (res.data || []).filter((i) => i.status !== 'PAID' && i.status !== 'CANCELLED');
      }),
  });

  // Fetch receivables ageing analysis
  const { data: receivablesData, isLoading: recLoading } = useQuery({
    queryKey: ['receivables'],
    queryFn: () => api.get('/billing/receivables').then((res) => res.data),
  });

  // Fetch recent payments
  const { data: paymentsData } = useQuery({
    queryKey: ['payments'],
    queryFn: () => api.get('/billing/payments?limit=30').then((res) => res.data),
  });

  const invoices = invoicesData || [];
  const receivables = receivablesData || [];
  const payments = paymentsData || [];

  const recordPaymentMutation = useMutation({
    mutationFn: (payload) => api.post('/billing/payments', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unpaidInvoices'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      setSelectedInvoiceId('');
      setAmount('');
      setTransactionRef('');
      setStatusMsg({ type: 'success', text: 'Payment recorded and outstanding updated!' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Payment recording failed' });
    },
  });

  const handleInvoiceChange = (invId) => {
    setSelectedInvoiceId(invId);
    const chosen = invoices.find((i) => i.id === Number(invId));
    if (chosen) {
      setSelectedCustomerId(String(chosen.customerId));
      setAmount(String(chosen.outstandingAmount));
    }
  };

  const handlePaymentSubmit = (e) => {
    e.preventDefault();
    if (!selectedInvoiceId || !amount) return;
    recordPaymentMutation.mutate({
      customerId: Number(selectedCustomerId),
      invoiceId: Number(selectedInvoiceId),
      amount: Number(amount),
      paymentMethod,
      transactionRef: transactionRef || null,
    });
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-slate-200 pb-3">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
          <CreditCard className="w-6 h-6 text-emerald-600" />
          <span>Customer Payments & Receivables Ageing</span>
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Record partial/full payments against invoices with overpayment protection & overdue ageing analysis
        </p>
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-lg text-xs flex justify-between items-center ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300'
              : 'bg-rose-50 text-rose-900 border border-rose-300'
          }`}
        >
          <span>{statusMsg.text}</span>
          <button onClick={() => setStatusMsg(null)} className="font-bold">
            ×
          </button>
        </div>
      )}

      {/* Receivables Ageing Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Customer Outstanding Balance & Ageing Analysis
          </h2>
          <span className="text-xs text-slate-500">Calculated from Due Date</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-4">Total Dues</th>
                <th className="py-2.5 px-4">Current (Not Due)</th>
                <th className="py-2.5 px-4">1-30 Days</th>
                <th className="py-2.5 px-4">31-60 Days</th>
                <th className="py-2.5 px-4">61-90 Days</th>
                <th className="py-2.5 px-4">90+ Days</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {recLoading ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    Loading receivables...
                  </td>
                </tr>
              ) : receivables.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    No customer receivables outstanding.
                  </td>
                </tr>
              ) : (
                receivables.map((r) => (
                  <tr key={r.customerId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {r.customerName}
                      <span className="block text-[10px] text-slate-400">{r.customerCode}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-rose-600">
                      Rs.{Number(r.totalOutstanding).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-emerald-600">
                      Rs.{Number(r.current).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono">Rs.{Number(r.overdue1To30).toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-mono">Rs.{Number(r.overdue31To60).toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-mono">Rs.{Number(r.overdue61To90).toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-mono text-rose-700 font-bold">
                      Rs.{Number(r.overdue90Plus).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Record Payment Form */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Record Customer Collection
          </h2>

          <form onSubmit={handlePaymentSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Select Invoice with Outstanding *
              </label>
              <select
                required
                value={selectedInvoiceId}
                onChange={(e) => handleInvoiceChange(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg bg-slate-50"
              >
                <option value="">-- Choose Invoice --</option>
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} - {inv.customerNameSnapshot} (Bal: Rs.{Number(inv.outstandingAmount).toFixed(2)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Payment Amount (Rs.) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Enter amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg"
              >
                <option value="UPI">UPI / GPay / PhonePe</option>
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                <option value="CHEQUE">Cheque</option>
                <option value="CASH">Cash</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Transaction / Reference #
              </label>
              <input
                type="text"
                placeholder="E.g. UPI-REF-112233"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={recordPaymentMutation.isPending || !selectedInvoiceId || !amount}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition disabled:opacity-50"
            >
              {recordPaymentMutation.isPending ? 'Recording...' : 'Post Customer Payment'}
            </button>
          </form>
        </div>

        {/* Recent Collections Table */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Recent Payment Receipts
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Receipt #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4">Invoice #</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900">
                        {p.paymentNumber}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {new Date(p.paymentDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{p.customer?.name}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {p.invoice?.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-4">{p.paymentMethod}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-emerald-700">
                        Rs.{Number(p.amount).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
