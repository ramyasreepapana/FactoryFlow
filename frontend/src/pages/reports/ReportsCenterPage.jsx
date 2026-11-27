import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  FileCode,
  Calendar,
  Filter,
} from 'lucide-react';

export default function ReportsCenterPage() {
  const [activeTab, setActiveTab] = useState('sales'); // 'sales' | 'gst' | 'purchases' | 'stock' | 'production' | 'audit'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  // Sales Register
  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: ['salesRegister', startDate, endDate],
    queryFn: () =>
      api
        .get(`/reports/sales-register?startDate=${startDate}&endDate=${endDate}`)
        .then((res) => res.data),
    enabled: activeTab === 'sales',
  });

  // GST Summary
  const { data: gstData, isLoading: gstLoading } = useQuery({
    queryKey: ['gstSummary', startDate, endDate],
    queryFn: () =>
      api
        .get(`/reports/gst-summary?startDate=${startDate}&endDate=${endDate}`)
        .then((res) => res.data),
    enabled: activeTab === 'gst',
  });

  // Purchase Register
  const { data: purchaseData, isLoading: purLoading } = useQuery({
    queryKey: ['purchaseRegister', startDate, endDate],
    queryFn: () =>
      api
        .get(`/reports/purchase-register?startDate=${startDate}&endDate=${endDate}`)
        .then((res) => res.data),
    enabled: activeTab === 'purchases',
  });

  // Stock Summary (Historical)
  const { data: stockData, isLoading: stockLoading } = useQuery({
    queryKey: ['stockReport', endDate],
    queryFn: () =>
      api.get(`/reports/stock-summary?asOfDate=${endDate}`).then((res) => res.data),
    enabled: activeTab === 'stock',
  });

  // Production Variance
  const { data: prodData, isLoading: prodLoading } = useQuery({
    queryKey: ['productionReport', startDate, endDate],
    queryFn: () =>
      api
        .get(`/reports/production-variance?startDate=${startDate}&endDate=${endDate}`)
        .then((res) => res.data),
    enabled: activeTab === 'production',
  });

  // Audit Logs
  const { data: auditData, isLoading: auditLoading } = useQuery({
    queryKey: ['auditLogs'],
    queryFn: () => api.get('/reports/audit-logs?limit=100').then((res) => res.data),
    enabled: activeTab === 'audit',
  });

  const handleExport = async (endpoint, format) => {
    try {
      const response = await api.get(`/reports/${endpoint}`, {
        params: {
          format,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          asOfDate: endDate || undefined,
        },
        responseType: 'blob',
      });
      const extension = format === 'excel' ? 'xlsx' : 'csv';
      const mimeType = format === 'excel' 
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
        : 'text/csv';
      const blob = new Blob([response.data], { type: mimeType });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', `${endpoint}_${new Date().toISOString().slice(0, 10)}.${extension}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error(`Failed to export ${endpoint} as ${format}:`, err);
    }
  };

  const handleTallyExport = async () => {
    try {
      const response = await api.get('/reports/tally-xml', {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'application/xml' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', `tally_sales_vouchers_${new Date().toISOString().slice(0, 10)}.xml`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error('Failed to export Tally XML:', err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
            <BarChart3 className="w-6 h-6 text-emerald-600" />
            <span>Auditor Reports & Regulatory Exports</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Read-only financial registers, GSTR-1/3B mapping, historical stock valuation & immutable audit trail
          </p>
        </div>

        {/* Global Export Options */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleExport(activeTab === 'sales' ? 'sales-register' : activeTab === 'gst' ? 'gst-summary' : activeTab === 'purchases' ? 'purchase-register' : activeTab === 'stock' ? 'stock-summary' : 'production-variance', 'csv')}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-700 hover:bg-slate-50 flex items-center space-x-1"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            onClick={() => handleExport(activeTab === 'sales' ? 'sales-register' : activeTab === 'gst' ? 'gst-summary' : activeTab === 'purchases' ? 'purchase-register' : activeTab === 'stock' ? 'stock-summary' : 'production-variance', 'excel')}
            className="px-2.5 py-1.5 border border-emerald-300 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 flex items-center space-x-1"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            onClick={handleTallyExport}
            className="px-2.5 py-1.5 border border-purple-300 rounded-lg text-xs font-semibold bg-purple-50 text-purple-800 hover:bg-purple-100 flex items-center space-x-1"
            title="Export Tally ERP Compatible XML"
          >
            <FileCode className="w-3.5 h-3.5 text-purple-600" />
            <span>Tally XML</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs & Date Range Filter */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs overflow-x-auto max-w-full">
          {[
            { id: 'sales', label: 'Sales Register' },
            { id: 'gst', label: 'GST Summary (GSTR-1/3B)' },
            { id: 'purchases', label: 'Purchase Register' },
            { id: 'stock', label: 'Historical Stock' },
            { id: 'production', label: 'Production Variance' },
            { id: 'audit', label: 'Audit Trail' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Date Filter */}
        <div className="flex items-center space-x-2 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="border border-slate-300 rounded-lg p-1.5 bg-white text-slate-700"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="border border-slate-300 rounded-lg p-1.5 bg-white text-slate-700"
          />
          {(startDate || endDate) && (
            <button
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="text-slate-400 hover:text-slate-600 font-bold"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Tab 1: Sales Register */}
      {activeTab === 'sales' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Invoice #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4">GSTIN</th>
                  <th className="py-2.5 px-4">Supply</th>
                  <th className="py-2.5 px-4">Taxable</th>
                  <th className="py-2.5 px-4">CGST</th>
                  <th className="py-2.5 px-4">SGST</th>
                  <th className="py-2.5 px-4">IGST</th>
                  <th className="py-2.5 px-4">Total</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {salesLoading ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-400">
                      Loading sales register...
                    </td>
                  </tr>
                ) : !salesData || salesData.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-400">
                      No sales invoice records found.
                    </td>
                  </tr>
                ) : (
                  salesData.map((s) => (
                    <tr key={s.invoiceNumber} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{s.invoiceNumber}</td>
                      <td className="py-2.5 px-4 text-slate-500">{s.invoiceDate}</td>
                      <td className="py-2.5 px-4 font-semibold">{s.customerName}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">{s.customerGstin}</td>
                      <td className="py-2.5 px-4 text-[11px]">{s.supplyType.replace('_', ' ')}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{s.taxableValue.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{s.cgstAmount.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{s.sgstAmount.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{s.igstAmount.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                        Rs.{s.totalAmount.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: GST Outward Summary (GSTR-1 & GSTR-3B Mapping) */}
      {activeTab === 'gst' && gstData && (
        <div className="space-y-4 text-xs">
          {/* GSTR-3B Table 3.1(a) Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center justify-between">
              <span>GSTR-3B Table 3.1(a) Outward Taxable Supplies</span>
              <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Auditor Ready
              </span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px]">Total Taxable Value</span>
                <span className="text-base font-bold font-mono text-slate-900">
                  Rs.{Number(gstData.gstr3bMapping.table3_1_a_outwardTaxableSupplies.taxableValue).toFixed(2)}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px]">Central Tax (CGST)</span>
                <span className="text-base font-bold font-mono text-slate-900">
                  Rs.{Number(gstData.gstr3bMapping.table3_1_a_outwardTaxableSupplies.centralTax).toFixed(2)}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px]">State Tax (SGST)</span>
                <span className="text-base font-bold font-mono text-slate-900">
                  Rs.{Number(gstData.gstr3bMapping.table3_1_a_outwardTaxableSupplies.stateTax).toFixed(2)}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px]">Integrated Tax (IGST)</span>
                <span className="text-base font-bold font-mono text-slate-900">
                  Rs.{Number(gstData.gstr3bMapping.table3_1_a_outwardTaxableSupplies.integratedTax).toFixed(2)}
                </span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                <span className="text-emerald-800 font-semibold block text-[11px]">Total Tax Collected</span>
                <span className="text-base font-bold font-mono text-emerald-900">
                  Rs.{Number(gstData.gstr3bMapping.table3_1_a_outwardTaxableSupplies.totalTax).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* GSTR-1 Table 12 HSN Summary */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm">GSTR-1 Table 12: HSN Summary of Outward Supplies</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                    <th className="py-2.5 px-4">HSN Code</th>
                    <th className="py-2.5 px-4">Description</th>
                    <th className="py-2.5 px-4">Total Quantity</th>
                    <th className="py-2.5 px-4">Taxable Value</th>
                    <th className="py-2.5 px-4">CGST</th>
                    <th className="py-2.5 px-4">SGST</th>
                    <th className="py-2.5 px-4">IGST</th>
                    <th className="py-2.5 px-4">Total Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {gstData.gstr1Mapping.table12_hsnSummary.map((hsn) => (
                    <tr key={hsn.hsnCode} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{hsn.hsnCode}</td>
                      <td className="py-2.5 px-4 font-medium">{hsn.description}</td>
                      <td className="py-2.5 px-4 font-mono">{hsn.totalQty} pkts</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{hsn.totalTaxable.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{hsn.cgstAmount.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{hsn.sgstAmount.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{hsn.igstAmount.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">Rs.{hsn.totalAmount.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Purchase Register */}
      {activeTab === 'purchases' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Purchase #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Supplier</th>
                  <th className="py-2.5 px-4">Material</th>
                  <th className="py-2.5 px-4">Quantity</th>
                  <th className="py-2.5 px-4">Purchase Rate</th>
                  <th className="py-2.5 px-4">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {purLoading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Loading purchase register...
                    </td>
                  </tr>
                ) : !purchaseData || purchaseData.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No purchase records found.
                    </td>
                  </tr>
                ) : (
                  purchaseData.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{p.purchaseNumber}</td>
                      <td className="py-2.5 px-4 text-slate-500">{p.purchaseDate}</td>
                      <td className="py-2.5 px-4 font-semibold">{p.supplierName}</td>
                      <td className="py-2.5 px-4 font-medium">{p.materialName}</td>
                      <td className="py-2.5 px-4 font-mono font-bold">
                        {p.quantity} {p.unit}
                      </td>
                      <td className="py-2.5 px-4 font-mono">Rs.{Number(p.unitRate).toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                        Rs.{Number(p.lineTotal).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Historical Stock Summary */}
      {activeTab === 'stock' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Opening</th>
                  <th className="py-2.5 px-4">Receipts (+)</th>
                  <th className="py-2.5 px-4">Issues (-)</th>
                  <th className="py-2.5 px-4">Closing Stock</th>
                  <th className="py-2.5 px-4">Valuation Rate</th>
                  <th className="py-2.5 px-4">Total Valuation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {stockLoading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Computing point-in-time stock ledger...
                    </td>
                  </tr>
                ) : !stockData?.items || stockData.items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      No stock history recorded.
                    </td>
                  </tr>
                ) : (
                  stockData.items.map((s) => (
                    <tr key={s.itemId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{s.code}</td>
                      <td className="py-2.5 px-4 font-semibold">{s.name}</td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-500">{s.itemCategory.replace('_', ' ')}</td>
                      <td className="py-2.5 px-4 font-mono">{s.openingStock} {s.baseUnit}</td>
                      <td className="py-2.5 px-4 font-mono text-emerald-700">+{s.totalReceipts}</td>
                      <td className="py-2.5 px-4 font-mono text-rose-700">-{s.totalIssues}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{s.closingStock} {s.baseUnit}</td>
                      <td className="py-2.5 px-4 font-mono">Rs.{s.latestUnitRate.toFixed(4)}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-emerald-800">Rs.{s.totalValuation.toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: Production Variance Report */}
      {activeTab === 'production' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Run #</th>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Planned Output</th>
                  <th className="py-2.5 px-4">Actual Good</th>
                  <th className="py-2.5 px-4">Damaged</th>
                  <th className="py-2.5 px-4">Yield Var %</th>
                  <th className="py-2.5 px-4">Total Cost</th>
                  <th className="py-2.5 px-4">Cost/Packet</th>
                  <th className="py-2.5 px-4">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {prodLoading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Loading variance analysis...
                    </td>
                  </tr>
                ) : !prodData || prodData.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      No production runs recorded yet.
                    </td>
                  </tr>
                ) : (
                  prodData.map((p) => (
                    <tr key={p.runNumber} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{p.runNumber}</td>
                      <td className="py-2.5 px-4 font-bold">{p.productName}</td>
                      <td className="py-2.5 px-4">{p.plannedOutput}</td>
                      <td className="py-2.5 px-4 font-bold text-emerald-700">{p.actualOutput}</td>
                      <td className="py-2.5 px-4 text-rose-600 font-medium">{p.damagedPouches}</td>
                      <td className="py-2.5 px-4 font-bold">
                        <span className={p.isYieldFlagged ? 'text-rose-700' : 'text-emerald-700'}>
                          {p.yieldVariancePct}% {p.isYieldFlagged && '(Flagged)'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono">Rs.{p.totalCost.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-mono font-semibold">Rs.{p.costPerPacket.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-bold text-emerald-600">{p.marginPct}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 6: Audit Trail */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Entity</th>
                  <th className="py-2.5 px-4">Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {auditLoading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading audit logs...
                    </td>
                  </tr>
                ) : !auditData || auditData.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No audit activity logged.
                    </td>
                  </tr>
                ) : (
                  auditData.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 text-slate-500 font-mono">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{log.user?.name}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          {log.userRole}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-bold text-emerald-700">{log.action}</td>
                      <td className="py-2.5 px-4">{log.entityType}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{log.referenceNumber || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
