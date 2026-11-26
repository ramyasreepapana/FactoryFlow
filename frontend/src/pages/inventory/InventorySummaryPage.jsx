import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { Boxes, AlertTriangle, CheckCircle, Search, Clock, ArrowDownUp } from 'lucide-react';

export default function InventorySummaryPage() {
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary'); // 'summary' | 'ledger' | 'batches'

  const { data: summaryData, isLoading: sumLoading } = useQuery({
    queryKey: ['inventorySummary'],
    queryFn: () => api.get('/inventory/summary').then((res) => res.data),
  });

  const { data: ledgerData, isLoading: ledLoading } = useQuery({
    queryKey: ['inventoryLedger'],
    queryFn: () => api.get('/inventory/ledger?limit=50').then((res) => res.data),
    enabled: activeTab === 'ledger',
  });

  const { data: batchesData, isLoading: batLoading } = useQuery({
    queryKey: ['inventoryBatches'],
    queryFn: () => api.get('/inventory/batches').then((res) => res.data),
    enabled: activeTab === 'batches',
  });

  const summary = summaryData || [];
  const ledger = ledgerData || [];
  const batches = batchesData || [];

  const filteredSummary = summary.filter((item) => {
    const matchCat = categoryFilter ? item.itemCategory === categoryFilter : true;
    const matchSearch = search
      ? item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.code.toLowerCase().includes(search.toLowerCase())
      : true;
    return matchCat && matchSearch;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
            <Boxes className="w-6 h-6 text-emerald-600" />
            <span>Stock Ledger & Always-Current Balances</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Never overwritten stock: derived from transaction movements (`Opening + Receipts - Issues = Closing`)
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
          <button
            onClick={() => setActiveTab('summary')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              activeTab === 'summary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Balances Summary
          </button>
          <button
            onClick={() => setActiveTab('ledger')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              activeTab === 'ledger' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Movements Ledger
          </button>
          <button
            onClick={() => setActiveTab('batches')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              activeTab === 'batches' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            FEFO Batches
          </button>
        </div>
      </div>

      {activeTab === 'summary' && (
        <div className="space-y-3">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-2 justify-between items-center">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search raw / packaging / finished..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-2 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg p-1.5 bg-white"
            >
              <option value="">All Categories</option>
              <option value="RAW_MATERIAL">Raw Materials</option>
              <option value="PACKAGING_MATERIAL">Packaging Materials</option>
              <option value="FINISHED_GOOD">Finished Goods</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                    <th className="py-2.5 px-4">Item Code</th>
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Physical Stock</th>
                    <th className="py-2.5 px-4">Reserved</th>
                    <th className="py-2.5 px-4">Available (ATP)</th>
                    <th className="py-2.5 px-4">Avg Valuation</th>
                    <th className="py-2.5 px-4">Total Value</th>
                    <th className="py-2.5 px-4">Reorder Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {sumLoading ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        Loading balances...
                      </td>
                    </tr>
                  ) : filteredSummary.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        No inventory balances found.
                      </td>
                    </tr>
                  ) : (
                    filteredSummary.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{item.code}</td>
                        <td className="py-2.5 px-4 font-semibold">{item.name}</td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-500">
                          {item.itemCategory.replace('_', ' ')}
                        </td>
                        <td className="py-2.5 px-4 font-bold font-mono text-slate-900">
                          {item.physicalQty} {item.baseUnit}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">
                          {item.reservedQty} {item.baseUnit}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-bold text-emerald-700">
                          {item.availableQty} {item.baseUnit}
                        </td>
                        <td className="py-2.5 px-4 font-mono">Rs.{Number(item.avgValuationRate).toFixed(4)}</td>
                        <td className="py-2.5 px-4 font-mono font-semibold">Rs.{Number(item.totalValue).toFixed(2)}</td>
                        <td className="py-2.5 px-4">
                          {item.isLowStock ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <AlertTriangle className="w-3 h-3 mr-1" />
                              Low Stock (&le; {item.reorderLevel})
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700">
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Healthy
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ledger' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Movement #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Item</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Direction</th>
                  <th className="py-2.5 px-4">Quantity</th>
                  <th className="py-2.5 px-4">Balance After</th>
                  <th className="py-2.5 px-4">Source Doc</th>
                  <th className="py-2.5 px-4">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {ledLoading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Loading ledger movements...
                    </td>
                  </tr>
                ) : ledger.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      No stock movements recorded.
                    </td>
                  </tr>
                ) : (
                  ledger.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-900 font-medium">{m.movementNumber}</td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {new Date(m.transactionDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 font-medium">{m.material?.name || m.product?.name}</td>
                      <td className="py-2.5 px-4 font-semibold text-[11px] text-slate-700">
                        {m.movementType.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                            m.direction === 'IN' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {m.direction === 'IN' ? '+ IN' : '- OUT'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold">
                        {Number(m.quantity)} {m.baseUnit}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {Number(m.balanceAfter)} {m.baseUnit}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{m.sourceDocRef}</td>
                      <td className="py-2.5 px-4 text-slate-600">{m.performedBy?.name}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'batches' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Batch #</th>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Mfg Date</th>
                  <th className="py-2.5 px-4">Expiry Date</th>
                  <th className="py-2.5 px-4">Initial Qty</th>
                  <th className="py-2.5 px-4">Remaining Qty</th>
                  <th className="py-2.5 px-4">Unit Cost</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {batLoading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Loading batches...
                    </td>
                  </tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No active product batches found.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{b.batchNumber}</td>
                      <td className="py-2.5 px-4 font-medium">{b.product?.name}</td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {new Date(b.mfgDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 font-mono">
                        {new Date(b.expiryDate).toLocaleDateString('en-IN')}
                        <span className="block text-[10px] text-slate-400">
                          {b.daysToExpiry > 0 ? `${b.daysToExpiry} days left` : 'Expired'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono">{Number(b.initialQty)} pkts</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-emerald-700">
                        {Number(b.remainingQty)} pkts
                      </td>
                      <td className="py-2.5 px-4 font-mono">Rs.{Number(b.unitCost).toFixed(2)}</td>
                      <td className="py-2.5 px-4">
                        {b.isExpired ? (
                          <span className="text-rose-600 font-bold">Expired</span>
                        ) : b.daysToExpiry <= 15 ? (
                          <span className="text-amber-600 font-bold">Near Expiry</span>
                        ) : (
                          <span className="text-emerald-600 font-medium">Valid FEFO</span>
                        )}
                      </td>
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
