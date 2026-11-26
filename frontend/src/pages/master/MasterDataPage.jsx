import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { Database, Package, Apple, Users, Truck, FileText } from 'lucide-react';

export default function MasterDataPage() {
  const [tab, setTab] = useState('products'); // 'products' | 'materials' | 'customers' | 'suppliers' | 'boms'

  const { data: products } = useQuery({
    queryKey: ['productsMaster'],
    queryFn: () => api.get('/master/products?limit=50').then((res) => res.data),
  });

  const { data: materials } = useQuery({
    queryKey: ['materialsMaster'],
    queryFn: () => api.get('/master/materials?limit=50').then((res) => res.data),
  });

  const { data: customers } = useQuery({
    queryKey: ['customersMaster'],
    queryFn: () => api.get('/master/customers?limit=50').then((res) => res.data),
  });

  const { data: suppliers } = useQuery({
    queryKey: ['suppliersMaster'],
    queryFn: () => api.get('/master/suppliers?limit=50').then((res) => res.data),
  });

  const { data: boms } = useQuery({
    queryKey: ['bomsMaster'],
    queryFn: () => api.get('/master/boms').then((res) => res.data),
  });

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-3">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
          <Database className="w-6 h-6 text-emerald-600" />
          <span>Master Records Management</span>
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Products, Materials, Customers, Suppliers, and Versioned Bills of Materials (BOM)
        </p>
      </div>

      {/* Tabs */}
      <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs overflow-x-auto">
        {[
          { id: 'products', label: 'Products' },
          { id: 'materials', label: 'Materials' },
          { id: 'customers', label: 'Customers' },
          { id: 'suppliers', label: 'Suppliers' },
          { id: 'boms', label: 'Bills of Materials' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              tab === t.id ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Products Table */}
      {tab === 'products' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b font-semibold">
              <tr>
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Product Name</th>
                <th className="py-2.5 px-4">Pack Size</th>
                <th className="py-2.5 px-4">Packets/Carton</th>
                <th className="py-2.5 px-4">Selling Price (Ex-GST)</th>
                <th className="py-2.5 px-4">GST Rate</th>
                <th className="py-2.5 px-4">HSN Code</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products?.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono font-medium">{p.code}</td>
                  <td className="py-2.5 px-4 font-bold">{p.name}</td>
                  <td className="py-2.5 px-4">{p.packSizeValue} {p.packSizeUnit}</td>
                  <td className="py-2.5 px-4 font-mono">{p.packetsPerCarton} pkts</td>
                  <td className="py-2.5 px-4 font-mono font-bold text-emerald-700">Rs.{Number(p.sellingPrice).toFixed(2)}</td>
                  <td className="py-2.5 px-4 font-semibold">{Number(p.gstRate)}%</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{p.hsnCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Materials Table */}
      {tab === 'materials' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b font-semibold">
              <tr>
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Material Name</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Base Unit</th>
                <th className="py-2.5 px-4">Valuation Rate</th>
                <th className="py-2.5 px-4">Reorder Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {materials?.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono font-medium">{m.code}</td>
                  <td className="py-2.5 px-4 font-bold">{m.name}</td>
                  <td className="py-2.5 px-4 text-[11px]">{m.materialType.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 font-mono">{m.baseUnit?.code}</td>
                  <td className="py-2.5 px-4 font-mono font-bold text-slate-900">Rs.{Number(m.valuationRate).toFixed(4)}</td>
                  <td className="py-2.5 px-4 font-mono">{Number(m.reorderLevel)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Customers Table */}
      {tab === 'customers' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b font-semibold">
              <tr>
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Customer Name</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">State</th>
                <th className="py-2.5 px-4">GSTIN</th>
                <th className="py-2.5 px-4">Assigned Salesman</th>
                <th className="py-2.5 px-4">Credit Days</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers?.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono font-medium">{c.code}</td>
                  <td className="py-2.5 px-4 font-bold">{c.name}</td>
                  <td className="py-2.5 px-4">{c.customerType}</td>
                  <td className="py-2.5 px-4">{c.state} (Code {c.stateCode})</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{c.gstin || 'Unregistered'}</td>
                  <td className="py-2.5 px-4 font-medium text-emerald-700">{c.assignedSalesman?.name || 'Unassigned'}</td>
                  <td className="py-2.5 px-4 font-mono">{c.creditPeriodDays} days</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Suppliers Table */}
      {tab === 'suppliers' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b font-semibold">
              <tr>
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Supplier Name</th>
                <th className="py-2.5 px-4">Contact</th>
                <th className="py-2.5 px-4">State</th>
                <th className="py-2.5 px-4">GSTIN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers?.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono font-medium">{s.code}</td>
                  <td className="py-2.5 px-4 font-bold">{s.name}</td>
                  <td className="py-2.5 px-4">{s.contactPerson} ({s.phone})</td>
                  <td className="py-2.5 px-4">{s.state}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{s.gstin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* BOMs Table */}
      {tab === 'boms' && (
        <div className="space-y-3">
          {boms?.map((bom) => (
            <div key={bom.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2 text-xs">
              <div className="flex justify-between items-center border-b pb-2">
                <div>
                  <span className="font-bold text-slate-900 text-sm">{bom.bomCode}</span>
                  <span className="ml-2 font-semibold text-slate-600">Product: {bom.product?.name}</span>
                </div>
                <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded text-[11px]">
                  Batch Yield: {Number(bom.expectedOutputQty)} packets
                </span>
              </div>
              <p className="text-[11px] text-slate-500">{bom.notes}</p>
              <div className="pt-2">
                <span className="font-semibold text-slate-700 block mb-1">Recipe Ingredients & Packaging:</span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {bom.items?.map((item) => (
                    <div key={item.id} className="p-2 bg-slate-50 rounded border border-slate-200">
                      <span className="font-medium text-slate-800 block truncate">{item.material?.name}</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {Number(item.standardQty)} {item.unit?.code}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
