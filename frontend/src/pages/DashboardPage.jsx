import React from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  TrendingUp,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Package,
  IndianRupee,
  Factory,
  Boxes,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

export default function DashboardPage() {
  const { user } = useAuth();

  const { data: kpis, isLoading: kpiLoading } = useQuery({
    queryKey: ['dashboardKpis'],
    queryFn: () => api.get('/dashboard/kpis').then((res) => res.data),
  });

  const { data: salesAnalytics } = useQuery({
    queryKey: ['salesAnalytics'],
    queryFn: () => api.get('/reports/customer-sales-analytics').then((res) => res.data),
  });

  const { data: varianceReport } = useQuery({
    queryKey: ['varianceReport'],
    queryFn: () => api.get('/reports/production-variance').then((res) => res.data),
  });

  const { data: inventoryAlerts } = useQuery({
    queryKey: ['inventoryAlerts'],
    queryFn: () => api.get('/inventory/alerts').then((res) => res.data),
  });

  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6'];

  return (
    <div className="space-y-6">
      {/* Top Welcome Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">
            Welcome back, {user?.name}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            FactoryFlow Integrated Production & Audit Management • Role: {user?.roleName || user?.role}
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Live Relational Database</span>
          </span>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Today's Orders</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            {kpiLoading ? '...' : kpis?.today?.orderCount ?? 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Value: Rs. {Number(kpis?.today?.salesAmount || 0).toFixed(2)}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Monthly Sales (Invoiced)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            Rs. {kpiLoading ? '...' : Number(kpis?.month?.revenueAmount || 0).toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Collections: Rs. {Number(kpis?.month?.collectionAmount || 0).toFixed(2)}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Customer Dues (Receivables)</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            Rs. {kpiLoading ? '...' : Number(kpis?.month?.receivablesAmount || 0).toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Pending Orders: {kpis?.operations?.pendingApprovals ?? 0}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Mfg Margin per Packet</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Factory className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            {kpiLoading ? '...' : `${Number(kpis?.operations?.averageManufacturingMarginPct || 0).toFixed(1)}%`}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Low stock alerts: {kpis?.operations?.lowStockAlertsCount ?? 0}
          </p>
        </div>
      </div>

      {/* Visual Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Customer-wise sales bar chart */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800 tracking-tight mb-4">
            Customer-wise Sales Distribution (Rs.)
          </h2>
          <div className="h-64">
            {salesAnalytics?.byCustomer && salesAnalytics.byCustomer.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesAnalytics.byCustomer}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => [`Rs. ${Number(value).toFixed(2)}`, 'Sales Value']} />
                  <Bar dataKey="totalSales" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs">
                <Boxes className="w-8 h-8 text-slate-300 mb-2" />
                <span>No customer transactions posted yet</span>
              </div>
            )}
          </div>
        </div>

        {/* Product Sales Breakdown Pie */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800 tracking-tight mb-4">
            Product Sales Breakdown
          </h2>
          <div className="h-64">
            {salesAnalytics?.byProduct && salesAnalytics.byProduct.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={salesAnalytics.byProduct}
                    dataKey="totalValue"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {salesAnalytics.byProduct.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`Rs. ${Number(value).toFixed(2)}`, 'Revenue']} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs">
                <Boxes className="w-8 h-8 text-slate-300 mb-2" />
                <span>No product sales recorded yet</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Operational Highlights & Variance Alerts Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800">
            Recent Production Runs & Variance Alerts (3% Tolerance)
          </h2>
          <span className="text-xs text-slate-500">Live Production Floor Snapshot</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-2.5 px-4">Run #</th>
                <th className="py-2.5 px-4">Product</th>
                <th className="py-2.5 px-4">Planned</th>
                <th className="py-2.5 px-4">Actual Good</th>
                <th className="py-2.5 px-4">Damaged</th>
                <th className="py-2.5 px-4">Yield Var %</th>
                <th className="py-2.5 px-4">Cost/Packet</th>
                <th className="py-2.5 px-4">Margin %</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {varianceReport && varianceReport.length > 0 ? (
                varianceReport.slice(0, 5).map((r) => (
                  <tr key={r.runNumber} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono font-medium">{r.runNumber}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{r.productName}</td>
                    <td className="py-2.5 px-4">{r.plannedOutput}</td>
                    <td className="py-2.5 px-4 font-semibold">{r.actualOutput}</td>
                    <td className="py-2.5 px-4 text-rose-600">{r.damagedPouches}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                          r.isYieldFlagged
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {r.yieldVariancePct > 0 ? `+${r.yieldVariancePct}%` : `${r.yieldVariancePct}%`}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono">Rs. {Number(r.costPerPacket).toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-600">{r.marginPct}%</td>
                    <td className="py-2.5 px-4">
                      {r.isYieldFlagged ? (
                        <span className="inline-flex items-center text-rose-600 font-semibold space-x-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Flagged (&gt;3%)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-emerald-600 font-medium space-x-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Within Tol.</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No production runs posted yet. Use Production Floor to start a run.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
