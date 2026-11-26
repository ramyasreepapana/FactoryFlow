import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Truck, CheckCircle, PackageCheck, AlertCircle } from 'lucide-react';

export default function DispatchManagementPage() {
  const queryClient = useQueryClient();
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [shipmentRef, setShipmentRef] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);

  // Fetch invoices with pending dispatches
  const { data: invoicesData, isLoading: invLoading } = useQuery({
    queryKey: ['pendingDispatchInvoices'],
    queryFn: () =>
      api.get('/billing/invoices?status=POSTED&limit=50').then((res) => {
        return (res.data || []).filter((inv) => inv.dispatchStatus !== 'DISPATCHED');
      }),
  });

  // Fetch recent dispatches
  const { data: dispatchesData, isLoading: dspLoading } = useQuery({
    queryKey: ['dispatches'],
    queryFn: () => api.get('/billing/dispatches?limit=30').then((res) => res.data),
  });

  const invoices = invoicesData || [];
  const dispatches = dispatchesData || [];

  const dispatchMutation = useMutation({
    mutationFn: (payload) => api.post('/billing/dispatches', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pendingDispatchInvoices'] });
      queryClient.invalidateQueries({ queryKey: ['dispatches'] });
      queryClient.invalidateQueries({ queryKey: ['inventorySummary'] });
      setSelectedInvoiceId('');
      setShipmentRef('');
      setVehicleNumber('');
      setStatusMsg({ type: 'success', text: 'Dispatch posted and finished goods inventory reduced!' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Dispatch failed' });
    },
  });

  const handleDispatch = (e) => {
    e.preventDefault();
    if (!selectedInvoiceId) return;
    dispatchMutation.mutate({
      invoiceId: Number(selectedInvoiceId),
      shipmentRef: shipmentRef || null,
      vehicleNumber: vehicleNumber || null,
    });
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-slate-200 pb-3">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
          <Truck className="w-6 h-6 text-emerald-600" />
          <span>Dispatch Management & FEFO Batch Allocation</span>
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Physical inventory deduction occurs on Dispatch with First-Expiry-First-Out batch tracking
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Col: Dispatch Form */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Record New Dispatch
          </h2>

          <form onSubmit={handleDispatch} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Select Invoiced Order *
              </label>
              <select
                required
                value={selectedInvoiceId}
                onChange={(e) => setSelectedInvoiceId(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg bg-slate-50"
              >
                <option value="">-- Choose Invoiced Order --</option>
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} - {inv.customerNameSnapshot} ({inv.placeOfSupply})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Shipment / Docket Reference
              </label>
              <input
                type="text"
                placeholder="E.g. LR-TN-998877"
                value={shipmentRef}
                onChange={(e) => setShipmentRef(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Vehicle Number</label>
              <input
                type="text"
                placeholder="E.g. TN 45 AB 1234"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={dispatchMutation.isPending || !selectedInvoiceId}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition disabled:opacity-50"
            >
              {dispatchMutation.isPending ? 'Processing Dispatch...' : 'Post Dispatch & Deduct Stock'}
            </button>
          </form>
        </div>

        {/* Right 2 Cols: Dispatched Shipments History */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Dispatched Shipments History
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Dispatch #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Invoice #</th>
                  <th className="py-2.5 px-4">Shipment Ref</th>
                  <th className="py-2.5 px-4">Vehicle #</th>
                  <th className="py-2.5 px-4">Dispatched By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {dspLoading ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      Loading dispatches...
                    </td>
                  </tr>
                ) : dispatches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No dispatches recorded yet.
                    </td>
                  </tr>
                ) : (
                  dispatches.map((dsp) => (
                    <tr key={dsp.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900">
                        {dsp.dispatchNumber}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {new Date(dsp.dispatchDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 font-medium">{dsp.invoice?.invoiceNumber}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {dsp.shipmentRef || 'Direct Delivery'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {dsp.vehicleNumber || 'Factory Van'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{dsp.dispatchedBy?.name}</td>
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
