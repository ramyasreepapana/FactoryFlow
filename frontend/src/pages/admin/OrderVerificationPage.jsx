import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import {
  CheckSquare,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Edit2,
  FileText,
  Clock,
  ArrowRight,
} from 'lucide-react';

export default function OrderVerificationPage() {
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  const { data: ordersData, isLoading } = useQuery({
    queryKey: ['incomingOrders'],
    queryFn: () => api.get('/orders?status=SUBMITTED&limit=50').then((res) => res.data),
  });

  const orders = ordersData || [];

  const approveMutation = useMutation({
    mutationFn: (orderId) => api.post(`/orders/${orderId}/approve`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incomingOrders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setSelectedOrder(null);
      setStatusMsg({ type: 'success', text: 'Order approved and finished goods reserved!' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Failed to approve order' });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ orderId, reason }) =>
      api.post(`/orders/${orderId}/reject`, { rejectionReason: reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incomingOrders'] });
      setSelectedOrder(null);
      setIsRejectModalOpen(false);
      setRejectReason('');
      setStatusMsg({ type: 'success', text: 'Order rejected successfully.' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Failed to reject order' });
    },
  });

  const editOrderMutation = useMutation({
    mutationFn: ({ orderId, items }) => api.put(`/orders/${orderId}`, { items }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['incomingOrders'] });
      setSelectedOrder(res.data);
      setEditingItem(null);
      setStatusMsg({ type: 'success', text: 'Order quantities/prices updated.' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Failed to update order' });
    },
  });

  const handleSaveEdit = (item) => {
    const updatedItems = selectedOrder.items.map((i) => {
      if (i.id === item.id) {
        return {
          productId: i.productId,
          quantity: Number(editQty || i.quantity),
          unitPrice: Number(editPrice || i.unitPrice),
        };
      }
      return {
        productId: i.productId,
        quantity: Number(i.quantity),
        unitPrice: Number(i.unitPrice),
      };
    });

    editOrderMutation.mutate({ orderId: selectedOrder.id, items: updatedItems });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
            <CheckSquare className="w-6 h-6 text-emerald-600" />
            <span>Incoming Order Verification & Stock Check</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Admin desk: Validate finished-goods availability, edit prices/quantities & approve orders
          </p>
        </div>
        <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
          Pending Verification: {orders.length}
        </span>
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
        {/* Left Column: Orders Queue */}
        <div className="lg:col-span-1 space-y-3">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Review Queue ({orders.length})
          </h2>

          {isLoading ? (
            <p className="text-xs text-slate-400 p-4">Loading queue...</p>
          ) : orders.length === 0 ? (
            <div className="bg-white p-6 rounded-xl border border-slate-200 text-center text-xs text-slate-400">
              <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <span>All incoming orders verified and processed!</span>
            </div>
          ) : (
            <div className="space-y-2">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  onClick={() => setSelectedOrder(ord)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition ${
                    selectedOrder?.id === ord.id
                      ? 'border-emerald-600 bg-emerald-50/50 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-mono font-bold text-slate-900">
                        {ord.orderNumber}
                      </span>
                      <p className="text-xs font-semibold text-slate-800 mt-0.5">
                        {ord.customer?.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Salesman: {ord.salesman?.name} • {ord.customer?.state}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-slate-900 font-mono">
                      Rs.{Number(ord.totalAmount).toFixed(2)}
                    </span>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">
                      {new Date(ord.orderDate).toLocaleDateString('en-IN')}
                    </span>
                    {ord.hasStockShortage ? (
                      <span className="text-rose-600 font-bold flex items-center space-x-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Shortage Flagged</span>
                      </span>
                    ) : (
                      <span className="text-emerald-600 font-medium flex items-center space-x-1">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Stock Available</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Order Verification Details */}
        <div className="lg:col-span-2">
          {selectedOrder ? (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <span>Order: {selectedOrder.orderNumber}</span>
                    {selectedOrder.hasStockShortage && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                        Insufficient Stock
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Customer: <strong className="text-slate-800">{selectedOrder.customer?.name}</strong>{' '}
                    ({selectedOrder.customer?.stateCode === '33' ? 'Intra-State: Tamil Nadu' : `Inter-State: ${selectedOrder.customer?.state}`})
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-400">Total Taxable Value</span>
                  <p className="text-lg font-bold font-mono text-slate-900">
                    Rs.{Number(selectedOrder.totalAmount).toFixed(2)}
                  </p>
                </div>
              </div>

              {/* Items Table with Stock Check */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Ordered Items & Live Stock Check
                </h4>

                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                      <tr>
                        <th className="py-2 px-3">Product</th>
                        <th className="py-2 px-3">Req. Qty</th>
                        <th className="py-2 px-3">Unit Price</th>
                        <th className="py-2 px-3">Available</th>
                        <th className="py-2 px-3">Shortage</th>
                        <th className="py-2 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedOrder.items?.map((item) => {
                        const check = selectedOrder.stockChecks?.find(
                          (c) => c.productId === item.productId
                        );
                        const isShort = check && !check.isSufficient;
                        return (
                          <tr key={item.id} className={isShort ? 'bg-rose-50/50' : ''}>
                            <td className="py-2 px-3 font-medium text-slate-900">
                              {item.product?.name}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold">
                              {Number(item.quantity)}
                            </td>
                            <td className="py-2 px-3 font-mono">
                              Rs.{Number(item.unitPrice).toFixed(2)}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-600">
                              {check?.availableQty ?? 0}
                            </td>
                            <td className="py-2 px-3">
                              {isShort ? (
                                <span className="text-rose-700 font-bold font-mono">
                                  -{check?.shortageQty} pkts
                                </span>
                              ) : (
                                <span className="text-emerald-600 font-medium">Covered</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItem(item);
                                  setEditQty(String(item.quantity));
                                  setEditPrice(String(item.unitPrice));
                                }}
                                className="text-slate-500 hover:text-emerald-700 font-medium flex items-center space-x-1 ml-auto"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Inline Edit Form if an item is being edited */}
              {editingItem && (
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-300 space-y-2">
                  <span className="text-xs font-bold text-slate-800">
                    Modify Quantity / Price for: {editingItem.product?.name}
                  </span>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-600 mb-1">Quantity (Packets)</label>
                      <input
                        type="number"
                        min="1"
                        value={editQty}
                        onChange={(e) => setEditQty(e.target.value)}
                        className="w-full p-1.5 border rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Unit Price (Rs.)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        className="w-full p-1.5 border rounded"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end space-x-2 pt-1">
                    <button
                      onClick={() => setEditingItem(null)}
                      className="px-2.5 py-1 text-xs border rounded bg-white text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleSaveEdit(editingItem)}
                      disabled={editOrderMutation.isPending}
                      className="px-3 py-1 text-xs font-semibold rounded bg-emerald-600 text-white"
                    >
                      {editOrderMutation.isPending ? 'Saving...' : 'Apply Adjustment'}
                    </button>
                  </div>
                </div>
              )}

              {/* Action Buttons: Approve / Reject */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(true)}
                  className="px-3 py-2 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-semibold flex items-center space-x-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject Order</span>
                </button>

                <button
                  type="button"
                  disabled={approveMutation.isPending || selectedOrder.hasStockShortage}
                  onClick={() => approveMutation.mutate(selectedOrder.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold text-white shadow-xs flex items-center space-x-1.5 ${
                    selectedOrder.hasStockShortage
                      ? 'bg-slate-400 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                  }`}
                  title={
                    selectedOrder.hasStockShortage
                      ? 'Cannot approve: stock shortage detected'
                      : 'Approve order and reserve stock'
                  }
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>
                    {approveMutation.isPending ? 'Approving...' : 'Approve & Reserve Stock'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="h-64 bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center text-slate-400 text-xs">
              <CheckSquare className="w-8 h-8 text-slate-300 mb-2" />
              <span>Select an incoming order from the queue to review stock and approve</span>
            </div>
          )}
        </div>
      </div>

      {/* Reject Reason Modal */}
      {isRejectModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Reject Order {selectedOrder.orderNumber}
            </h3>
            <p className="text-xs text-slate-500">
              Please provide an audited reason for rejecting this customer order.
            </p>
            <textarea
              rows={3}
              placeholder="E.g. Incomplete payment terms or unverified customer address"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:outline-hidden focus:border-rose-500"
            />
            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setIsRejectModalOpen(false)}
                className="px-3 py-1.5 text-xs border rounded-lg text-slate-600"
              >
                Cancel
              </button>
              <button
                disabled={!rejectReason.trim() || rejectMutation.isPending}
                onClick={() =>
                  rejectMutation.mutate({ orderId: selectedOrder.id, reason: rejectReason })
                }
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
