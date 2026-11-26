import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { saveOfflineOrder } from '../../services/offlineDb';
import { v4 as uuidv4 } from 'uuid';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle,
  WifiOff,
  Search,
  IndianRupee,
  AlertCircle,
  PackageCheck,
} from 'lucide-react';

export default function SalesmanOrderPage() {
  const { user, isOnline, updatePendingCount } = useAuth();
  const queryClient = useQueryClient();

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [cart, setCart] = useState({}); // { [productId]: quantity }
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // Fetch active assigned customers
  const { data: customersData } = useQuery({
    queryKey: ['customers'],
    queryFn: () => api.get('/master/customers?active=true&limit=100').then((res) => res.data),
  });

  // Fetch products
  const { data: productsData } = useQuery({
    queryKey: ['products'],
    queryFn: () => api.get('/master/products?active=true&limit=50').then((res) => res.data),
  });

  const customers = customersData || [];
  const products = productsData || [];

  const updateCartQty = (productId, delta) => {
    setCart((prev) => {
      const current = prev[productId] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const setCartExact = (productId, qty) => {
    const parsed = Math.max(0, Number(qty) || 0);
    setCart((prev) => {
      if (parsed === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: parsed };
    });
  };

  // Cart calculations
  const cartItems = Object.entries(cart).map(([productId, quantity]) => {
    const product = products.find((p) => p.id === Number(productId));
    const price = Number(product?.sellingPrice || 0);
    const gstRate = Number(product?.gstRate || 0);
    const taxable = quantity * price;
    const tax = taxable * (gstRate / 100);
    return {
      product,
      productId: Number(productId),
      quantity,
      unitPrice: price,
      taxable,
      tax,
      total: taxable + tax,
    };
  });

  const cartSubtotal = cartItems.reduce((acc, i) => acc + i.taxable, 0);
  const cartTax = cartItems.reduce((acc, i) => acc + i.tax, 0);
  const cartGrandTotal = cartSubtotal + cartTax;

  const submitOrderMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCustomerId) throw new Error('Please select a customer');
      if (cartItems.length === 0) throw new Error('Cart is empty. Add at least one product.');

      const submissionId = `ORD-CLI-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const payload = {
        customerId: Number(selectedCustomerId),
        clientSubmissionId: submissionId,
        notes: notes || null,
        items: cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      };

      if (!isOnline) {
        await saveOfflineOrder(payload);
        await updatePendingCount();
        return { isOfflineSaved: true, orderNumber: `OFFLINE-${submissionId.slice(-6)}` };
      }

      const res = await api.post('/orders', payload);
      return res.data;
    },
    onSuccess: (data) => {
      setSubmittedOrder(data);
      setCart({});
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => {
      setErrorMsg(err?.message || 'Failed to place order');
    },
  });

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
            <ShoppingCart className="w-6 h-6 text-emerald-600" />
            <span>Field Order Placement</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Fast mobile order entry with price list & offline IndexedDB support
          </p>
        </div>
        {!isOnline && (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Offline Mode: Orders will queue locally</span>
          </span>
        )}
      </div>

      {submittedOrder && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-4 rounded-xl flex items-start justify-between">
          <div className="flex items-start space-x-3">
            <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold">
                {submittedOrder.isOfflineSaved
                  ? 'Order Saved to Offline Queue!'
                  : `Order Successfully Placed: ${submittedOrder.orderNumber}`}
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                {submittedOrder.isOfflineSaved
                  ? 'Your order has been safely persisted in IndexedDB and will automatically sync when network returns.'
                  : 'Submitted directly to the factory billing desk for verification and approval.'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setSubmittedOrder(null)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-950 underline"
          >
            New Order
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-300 text-rose-800 p-3 rounded-lg text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="font-bold ml-2">
            ×
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Customer & Product Catalog */}
        <div className="lg:col-span-2 space-y-4">
          {/* Customer Selection Card */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Select Customer (Retailer / Distributor) *
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full text-xs sm:text-sm font-medium border border-slate-300 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="">-- Choose Customer --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}) - {c.state} [{c.customerType}]
                </option>
              ))}
            </select>
          </div>

          {/* Product Catalog */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Product Catalog ({filteredProducts.length})
              </h2>
              <div className="relative w-48">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search snacks..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 pr-2 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredProducts.map((p) => {
                const inCartQty = cart[p.id] || 0;
                return (
                  <div
                    key={p.id}
                    className={`p-3.5 rounded-xl border transition-all ${
                      inCartQty > 0
                        ? 'border-emerald-500 bg-emerald-50/40 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-xs font-bold text-slate-900 leading-tight">{p.name}</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          SKU: {p.sku} • {p.packSizeValue} {p.packSizeUnit}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded">
                        Rs.{Number(p.sellingPrice).toFixed(2)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500 font-medium">
                        GST: {Number(p.gstRate)}%
                      </span>

                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(p.id, -1)}
                          className="w-7 h-7 rounded-lg border border-slate-300 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-100 active:scale-95"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min="0"
                          value={inCartQty}
                          onChange={(e) => setCartExact(p.id, e.target.value)}
                          className="w-12 text-center text-xs font-bold border border-slate-300 rounded-lg py-1"
                        />
                        <button
                          type="button"
                          onClick={() => updateCartQty(p.id, 1)}
                          className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center hover:bg-emerald-700 active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Col: Order Summary & Placement */}
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs sticky top-20">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider pb-2 border-b border-slate-200 flex items-center justify-between">
              <span>Order Summary</span>
              <span className="text-emerald-600 font-bold">{cartItems.length} items</span>
            </h2>

            {cartItems.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                <ShoppingCart className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p>No snacks added yet.</p>
                <p className="text-[11px] mt-0.5">Use + controls on items to build order</p>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {cartItems.map((item) => (
                    <div key={item.productId} className="py-2 flex justify-between items-center">
                      <div>
                        <p className="font-semibold text-slate-800">{item.product.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {item.quantity} pkts × Rs.{item.unitPrice.toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-900">Rs.{item.total.toFixed(2)}</span>
                        <button
                          onClick={() => updateCartQty(item.productId, -item.quantity)}
                          className="text-rose-500 hover:text-rose-700 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Taxable Subtotal:</span>
                    <span className="font-mono">Rs.{cartSubtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Estimated GST (5%):</span>
                    <span className="font-mono">Rs.{cartTax.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-100">
                    <span>Total Order Value:</span>
                    <span className="text-emerald-700 font-mono font-extrabold">
                      Rs.{cartGrandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="pt-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Order Notes / Delivery Remarks
                  </label>
                  <textarea
                    rows={2}
                    placeholder="E.g. urgent morning delivery required"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full text-xs p-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-emerald-500"
                  />
                </div>

                <button
                  type="button"
                  disabled={submitOrderMutation.isPending || !selectedCustomerId || cartItems.length === 0}
                  onClick={() => submitOrderMutation.mutate()}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs shadow-sm shadow-emerald-600/30 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>
                    {submitOrderMutation.isPending
                      ? 'Submitting...'
                      : isOnline
                      ? 'Submit Order to Factory'
                      : 'Save Order to Offline Queue'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
