import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';
import {
  Factory,
  PlusCircle,
  AlertTriangle,
  CheckCircle,
  Boxes,
  Zap,
  TrendingDown,
  Layers,
  ArrowRight,
  Calculator,
} from 'lucide-react';

export default function ProductionDashboardPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [isStartRunOpen, setIsStartRunOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [batches, setBatches] = useState(1);
  const [statusMsg, setStatusMsg] = useState(null);

  // Actual output inputs for start run
  const [actualGoodOutput, setActualGoodOutput] = useState(188);
  const [damagedPouches, setDamagedPouches] = useState(6);
  const [actualFlour, setActualFlour] = useState(40);
  const [actualOil, setActualOil] = useState(10.5);
  const [actualSpice, setActualSpice] = useState(1.2);
  const [actualCartons, setActualCartons] = useState(9);

  // Overheads modal
  const [overheadRunId, setOverheadRunId] = useState(null);
  const [labourCost, setLabourCost] = useState('1200');
  const [gasAndPowerCost, setGasAndPowerCost] = useState('600');

  // Purchase Raw Material modal
  const [isPurchaseOpen, setIsPurchaseOpen] = useState(false);
  const [purchaseSupplierId, setPurchaseSupplierId] = useState('');
  const [purchaseMaterialId, setPurchaseMaterialId] = useState('');
  const [purchaseQty, setPurchaseQty] = useState('100');
  const [purchaseRate, setPurchaseRate] = useState('45');
  const [purchaseRef, setPurchaseRef] = useState('PO-2026-001');

  // Fetch production runs
  const { data: runsData, isLoading: runsLoading } = useQuery({
    queryKey: ['productionRuns'],
    queryFn: () => api.get('/production/runs?limit=30').then((res) => res.data),
  });

  // Fetch products with active BOMs
  const { data: productsData } = useQuery({
    queryKey: ['products'],
    queryFn: () => api.get('/master/products?active=true&limit=50').then((res) => res.data),
  });

  // Fetch materials for ID mapping
  const { data: materialsData } = useQuery({
    queryKey: ['materials'],
    queryFn: () => api.get('/master/materials?active=true&limit=50').then((res) => res.data),
  });

  // Fetch production planning suggestions (Stretch Goal)
  const { data: planningData } = useQuery({
    queryKey: ['productionPlanning'],
    queryFn: () => api.get('/production/planning').then((res) => res.data),
  });

  // Fetch suppliers for purchase modal
  const { data: suppliersData } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => api.get('/master/suppliers?active=true&limit=50').then((res) => res.data),
  });

  const runs = runsData || [];
  const products = productsData || [];
  const materials = materialsData || [];
  const planning = planningData || [];
  const suppliers = suppliersData || [];

  const createPurchaseMutation = useMutation({
    mutationFn: (payload) => api.post('/purchases', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventorySummary'] });
      queryClient.invalidateQueries({ queryKey: ['inventoryLedger'] });
      setIsPurchaseOpen(false);
      setStatusMsg({ type: 'success', text: 'Raw material purchase recorded successfully! Moving average valuation updated.' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Failed to record purchase' });
    },
  });

  const postRunMutation = useMutation({
    mutationFn: (payload) => api.post('/production/runs', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['productionRuns'] });
      queryClient.invalidateQueries({ queryKey: ['inventorySummary'] });
      queryClient.invalidateQueries({ queryKey: ['varianceReport'] });
      setIsStartRunOpen(false);
      setStatusMsg({ type: 'success', text: 'Production run posted, stock updated and variances calculated!' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Production run failed' });
    },
  });

  const addOverheadMutation = useMutation({
    mutationFn: ({ runId, payload }) => api.post(`/production/runs/${runId}/overheads`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['productionRuns'] });
      queryClient.invalidateQueries({ queryKey: ['varianceReport'] });
      setOverheadRunId(null);
      setStatusMsg({ type: 'success', text: 'Overheads added and cost per packet recalculated!' });
    },
    onError: (err) => {
      setStatusMsg({ type: 'error', text: err?.message || 'Failed to add overheads' });
    },
  });

  const handleStartRun = (e) => {
    e.preventDefault();
    if (!selectedProductId) return;

    // Find material IDs for consumptions
    const flourMat = materials.find((m) => m.code === 'MAT-FLOUR');
    const oilMat = materials.find((m) => m.code === 'MAT-OIL');
    const spiceMat = materials.find((m) => m.code === 'MAT-SPICE');
    const pouchMat = materials.find((m) => m.code === 'MAT-POUCH-200');
    const cartonMat = materials.find((m) => m.code === 'MAT-CARTON-20');

    const totalPouches = Number(actualGoodOutput) + Number(damagedPouches); // 188 + 6 = 194

    const consumptions = [
      flourMat && { materialId: flourMat.id, actualQty: Number(actualFlour) },
      oilMat && { materialId: oilMat.id, actualQty: Number(actualOil) },
      spiceMat && { materialId: spiceMat.id, actualQty: Number(actualSpice) },
      pouchMat && { materialId: pouchMat.id, actualQty: totalPouches, damagedQty: Number(damagedPouches) },
      cartonMat && { materialId: cartonMat.id, actualQty: Number(actualCartons) },
    ].filter(Boolean);

    postRunMutation.mutate({
      productId: Number(selectedProductId),
      batches: Number(batches),
      postImmediately: true,
      actualGoodOutputQty: Number(actualGoodOutput),
      damagedPouchQty: Number(damagedPouches),
      consumptions,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
            <Factory className="w-6 h-6 text-emerald-600" />
            <span>Production Floor & Recipe Runs (BOM)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Planned vs actual material consumption, automatic stock updates, variance analysis (3% tolerance) & costing
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              const flour = materials.find((m) => m.code === 'MAT-FLOUR') || materials[0];
              if (flour) setPurchaseMaterialId(String(flour.id));
              if (suppliers[0]) setPurchaseSupplierId(String(suppliers[0].id));
              setIsPurchaseOpen(true);
            }}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-xs"
          >
            <Boxes className="w-4 h-4 text-emerald-400" />
            <span>Record RM Purchase</span>
          </button>

          <button
            onClick={() => {
              const murukku = products.find((p) => p.code === 'PRD-MRK-200');
              if (murukku) setSelectedProductId(String(murukku.id));
              setIsStartRunOpen(true);
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Start Production Run</span>
          </button>
        </div>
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

      {/* Stretch Feature: Production Planning from Pending Orders */}
      {planning.some((p) => p.additionalRequiredQty > 0) && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2">
          <div className="flex items-center space-x-2 text-amber-900 font-bold text-xs">
            <Calculator className="w-4 h-4 text-amber-600" />
            <span>Production Planning Advice: Unfulfilled Pending Orders Detected</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {planning
              .filter((p) => p.additionalRequiredQty > 0)
              .map((plan) => (
                <div key={plan.productId} className="bg-white p-3 rounded-lg border border-amber-200">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-900">{plan.productName}</span>
                    <span className="text-amber-800 font-semibold">
                      Shortfall: {plan.additionalRequiredQty} pkts
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Demand: {plan.pendingOrderDemandQty} pkts | Physical Stock: {plan.physicalStockQty} pkts
                  </p>
                  <div className="mt-2 text-emerald-700 font-semibold bg-emerald-50 p-1.5 rounded">
                    Suggested Production: {plan.suggestedBatches} batch ({plan.suggestedBatches * plan.standardBatchYield} pkts yield)
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Production Runs History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Production Runs & Variance Analysis
          </h2>
          <span className="text-xs text-slate-500">Benchmark Tolerance: 3.0%</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-2.5 px-4">Run #</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Product</th>
                <th className="py-2.5 px-4">Planned</th>
                <th className="py-2.5 px-4">Good Output</th>
                <th className="py-2.5 px-4">Damaged</th>
                <th className="py-2.5 px-4">Yield Var %</th>
                <th className="py-2.5 px-4">Total Cost</th>
                <th className="py-2.5 px-4">Cost/Packet</th>
                <th className="py-2.5 px-4">Margin %</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {runsLoading ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-400">
                    Loading production runs...
                  </td>
                </tr>
              ) : runs.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-400">
                    No production runs recorded yet. Click "Start Production Run" to execute batch recipe.
                  </td>
                </tr>
              ) : (
                runs.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{r.runNumber}</td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {new Date(r.startedAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{r.product?.name}</td>
                    <td className="py-2.5 px-4">{Number(r.plannedOutputQty)}</td>
                    <td className="py-2.5 px-4 font-bold text-emerald-700">
                      {Number(r.actualGoodOutputQty)}
                    </td>
                    <td className="py-2.5 px-4 text-rose-600 font-medium">
                      {Number(r.damagedPouchQty)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold ${
                          r.isYieldVarianceFlagged
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {Number(r.yieldVariancePct)}%
                        {r.isYieldVarianceFlagged && ' (Flagged)'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold">
                      Rs.{Number(r.totalManufacturingCost).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      Rs.{Number(r.costPerPacket).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-emerald-600">
                      {Number(r.marginPct).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => setOverheadRunId(r.id)}
                        className="text-xs text-blue-600 hover:text-blue-800 font-semibold"
                      >
                        + Add Overheads
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Start Production Run Modal */}
      {isStartRunOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Start Production Run (BOM Recipe)
                </h3>
                <p className="text-xs text-slate-500">
                  Select product & enter actual output and consumption for automatic stock updates
                </p>
              </div>
              <button onClick={() => setIsStartRunOpen(false)} className="font-bold text-slate-400">
                ×
              </button>
            </div>

            <form onSubmit={handleStartRun} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Product *</label>
                  <select
                    required
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg bg-slate-50"
                  >
                    <option value="">-- Choose Product --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Batches Scale</label>
                  <input
                    type="number"
                    min="1"
                    value={batches}
                    onChange={(e) => setBatches(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Benchmark Output fields */}
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 space-y-2">
                <span className="font-bold text-emerald-950 block">
                  Finished Goods Output (Murukku 200 g Benchmark)
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-emerald-900 mb-1">
                      Good Packets Produced *
                    </label>
                    <input
                      type="number"
                      required
                      value={actualGoodOutput}
                      onChange={(e) => setActualGoodOutput(e.target.value)}
                      className="w-full p-2 border border-emerald-300 rounded-lg bg-white font-bold text-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-emerald-900 mb-1">
                      Damaged Pouches (Scrap) *
                    </label>
                    <input
                      type="number"
                      required
                      value={damagedPouches}
                      onChange={(e) => setDamagedPouches(e.target.value)}
                      className="w-full p-2 border border-emerald-300 rounded-lg bg-white font-bold text-rose-700"
                    />
                  </div>
                </div>
              </div>

              {/* Material issues inputs */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-800 block">Actual Material Consumption</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">Flour (kg)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={actualFlour}
                      onChange={(e) => setActualFlour(e.target.value)}
                      className="w-full p-1.5 border rounded bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Cooking Oil (litres)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={actualOil}
                      onChange={(e) => setActualOil(e.target.value)}
                      className="w-full p-1.5 border rounded bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Salt & Spice Mix (kg)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={actualSpice}
                      onChange={(e) => setActualSpice(e.target.value)}
                      className="w-full p-1.5 border rounded bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Cartons Consumed (pcs)</label>
                    <input
                      type="number"
                      step="1"
                      value={actualCartons}
                      onChange={(e) => setActualCartons(e.target.value)}
                      className="w-full p-1.5 border rounded bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsStartRunOpen(false)}
                  className="px-3 py-2 border rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={postRunMutation.isPending}
                  className="px-4 py-2 font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                >
                  {postRunMutation.isPending ? 'Posting Run...' : 'Post Production Run'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Overheads Modal (Step 8 of Benchmark) */}
      {overheadRunId && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">
              Add Direct Overheads to Production Run
            </h3>
            <p className="text-slate-500">
              Allocates direct labour, gas & power costs to recalculate total manufacturing cost and margin per packet.
            </p>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Labour Cost (Rs.)</label>
              <input
                type="number"
                value={labourCost}
                onChange={(e) => setLabourCost(e.target.value)}
                className="w-full p-2 border rounded-lg font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Gas & Power Cost (Rs.)</label>
              <input
                type="number"
                value={gasAndPowerCost}
                onChange={(e) => setGasAndPowerCost(e.target.value)}
                className="w-full p-2 border rounded-lg font-bold"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t">
              <button
                onClick={() => setOverheadRunId(null)}
                className="px-3 py-1.5 border rounded-lg text-slate-600"
              >
                Cancel
              </button>
              <button
                disabled={addOverheadMutation.isPending}
                onClick={() =>
                  addOverheadMutation.mutate({
                    runId: overheadRunId,
                    payload: {
                      labourCost: Number(labourCost),
                      gasAndPowerCost: Number(gasAndPowerCost),
                    },
                  })
                }
                className="px-4 py-1.5 font-bold rounded-lg bg-emerald-600 text-white"
              >
                {addOverheadMutation.isPending ? 'Recalculating...' : 'Apply & Recalculate'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Purchase Raw Material */}
      {isPurchaseOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                <Boxes className="w-4 h-4 text-emerald-600" />
                <span>Record Raw Material Purchase (Step 1)</span>
              </h2>
              <button
                onClick={() => setIsPurchaseOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supplier</label>
                <select
                  value={purchaseSupplierId}
                  onChange={(e) => setPurchaseSupplierId(e.target.value)}
                  className="w-full p-2 border rounded-lg bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Raw Material</label>
                <select
                  value={purchaseMaterialId}
                  onChange={(e) => setPurchaseMaterialId(e.target.value)}
                  className="w-full p-2 border rounded-lg bg-white"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code}) - {m.unit?.symbol || 'unit'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantity</label>
                  <input
                    type="number"
                    step="0.01"
                    value={purchaseQty}
                    onChange={(e) => setPurchaseQty(e.target.value)}
                    className="w-full p-2 border rounded-lg font-bold"
                    placeholder="100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Rate / Unit (Rs.)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={purchaseRate}
                    onChange={(e) => setPurchaseRate(e.target.value)}
                    className="w-full p-2 border rounded-lg font-bold"
                    placeholder="45"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">PO / Invoice Reference</label>
                <input
                  type="text"
                  value={purchaseRef}
                  onChange={(e) => setPurchaseRef(e.target.value)}
                  className="w-full p-2 border rounded-lg"
                  placeholder="PO-2026-001"
                />
              </div>

              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-[11px] text-slate-600">
                Total Value: <span className="font-bold text-slate-900">Rs.{(Number(purchaseQty || 0) * Number(purchaseRate || 0)).toFixed(2)}</span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  Automatically updates moving weighted-average unit valuation and adds to Stock Ledger.
                </span>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t">
              <button
                onClick={() => setIsPurchaseOpen(false)}
                className="px-3 py-1.5 border rounded-lg text-slate-600"
              >
                Cancel
              </button>
              <button
                disabled={createPurchaseMutation.isPending || !purchaseMaterialId || !purchaseSupplierId}
                onClick={() => {
                  createPurchaseMutation.mutate({
                    supplierId: Number(purchaseSupplierId),
                    referenceNumber: purchaseRef,
                    items: [
                      {
                        materialId: Number(purchaseMaterialId),
                        quantity: Number(purchaseQty),
                        unitRate: Number(purchaseRate),
                      },
                    ],
                  });
                }}
                className="px-4 py-1.5 font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {createPurchaseMutation.isPending ? 'Saving...' : 'Post Purchase & Update Stock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
