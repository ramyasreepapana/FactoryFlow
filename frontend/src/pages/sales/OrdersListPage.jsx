import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Search,
  Filter,
  CheckCircle,
  Clock,
  FileText,
  Truck,
  XCircle,
  AlertTriangle,
  Eye,
} from 'lucide-react';

export default function OrdersListPage() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['orders', statusFilter, search, page],
    queryFn: () =>
      api
        .get(`/orders?status=${statusFilter}&search=${search}&page=${page}&limit=15`)
        .then((res) => res),
  });

  const orders = data?.data || [];
  const meta = data?.meta || { totalPages: 1, total: 0 };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SUBMITTED':
      case 'UNDER_REVIEW':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <Clock className="w-3 h-3 mr-1" />
            {status.replace('_', ' ')}
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200">
            <CheckCircle className="w-3 h-3 mr-1" />
            Approved
          </span>
        );
      case 'INVOICED':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
            <FileText className="w-3 h-3 mr-1" />
            Invoiced
          </span>
        );
      case 'DISPATCHED':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <Truck className="w-3 h-3 mr-1" />
            Dispatched
          </span>
        );
      case 'REJECTED':
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
            <XCircle className="w-3 h-3 mr-1" />
            {status}
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Orders History</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.role === 'SALESMAN'
              ? 'View and track all your field customer orders'
              : 'Complete order registry across all field salesmen'}
          </p>
        </div>

        {/* Filters */}
        <div className="flex items-center space-x-2">
          <div className="relative w-44 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search order # / customer..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-8 pr-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs border border-slate-300 rounded-lg p-1.5 bg-white"
          >
            <option value="">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="APPROVED">Approved</option>
            <option value="INVOICED">Invoiced</option>
            <option value="DISPATCHED">Dispatched</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-2.5 px-4">Order #</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Customer</th>
                {user?.role !== 'SALESMAN' && <th className="py-2.5 px-4">Salesman</th>}
                <th className="py-2.5 px-4">Total Value</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Stock Coverage</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No orders found matching criteria.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900">
                      {ord.orderNumber}
                      {ord.isOfflineSync && (
                        <span className="ml-1 text-[10px] bg-slate-100 text-slate-600 px-1 py-0.5 rounded">
                          Offline Sync
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {new Date(ord.orderDate).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {ord.customer?.name}
                      <span className="block text-[10px] text-slate-400">{ord.customer?.state}</span>
                    </td>
                    {user?.role !== 'SALESMAN' && (
                      <td className="py-2.5 px-4 text-slate-600">{ord.salesman?.name}</td>
                    )}
                    <td className="py-2.5 px-4 font-semibold text-slate-900 font-mono">
                      Rs. {Number(ord.totalAmount).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4">{getStatusBadge(ord.status)}</td>
                    <td className="py-2.5 px-4">
                      {ord.hasStockShortage ? (
                        <span className="text-rose-600 font-semibold flex items-center space-x-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Shortage</span>
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-medium flex items-center space-x-1">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Stock Available</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => setSelectedOrder(ord)}
                        className="text-emerald-700 hover:text-emerald-900 font-semibold flex items-center space-x-1 ml-auto"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {meta.page} of {meta.totalPages} ({meta.total} total orders)
            </span>
            <div className="space-x-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="px-2.5 py-1 border rounded disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= meta.totalPages}
                onClick={() => setPage(page + 1)}
                className="px-2.5 py-1 border rounded disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Order Details: {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedOrder.customer?.name} •{' '}
                  {new Date(selectedOrder.orderDate).toLocaleDateString('en-IN')}
                </p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-base"
              >
                ×
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Status:</span>
                <span>{getStatusBadge(selectedOrder.status)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Salesman:</span>
                <span className="font-medium text-slate-900">{selectedOrder.salesman?.name}</span>
              </div>
              {selectedOrder.rejectionReason && (
                <div className="bg-rose-50 text-rose-800 p-2 rounded border border-rose-200">
                  <span className="font-semibold">Rejection Reason:</span>{' '}
                  {selectedOrder.rejectionReason}
                </div>
              )}

              <div className="pt-2 border-t">
                <span className="font-bold text-slate-800">Ordered Products</span>
                <div className="mt-2 divide-y divide-slate-100 max-h-40 overflow-y-auto">
                  {selectedOrder.items?.map((item) => (
                    <div key={item.id} className="py-1.5 flex justify-between items-center">
                      <div>
                        <span className="font-medium text-slate-800">{item.product?.name}</span>
                        <span className="block text-[10px] text-slate-500">
                          {Number(item.quantity)} packets @ Rs.{Number(item.unitPrice).toFixed(2)}
                        </span>
                      </div>
                      <span className="font-mono font-semibold">
                        Rs.{Number(item.lineTotal).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t flex justify-between text-xs font-bold text-slate-900">
                <span>Total Value:</span>
                <span className="text-emerald-700 font-mono text-sm">
                  Rs.{Number(selectedOrder.totalAmount).toFixed(2)}
                </span>
              </div>
            </div>

            <button
              onClick={() => setSelectedOrder(null)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
