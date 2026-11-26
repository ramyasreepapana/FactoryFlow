import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Factory, ShieldCheck, UserCheck, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('admin@factoryflow.local');
  const [password, setPassword] = useState('Factory@123');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e?.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err?.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const quickLogins = [
    { role: 'Factory Admin', email: 'admin@factoryflow.local', color: 'border-blue-500 bg-blue-50 text-blue-900', desc: 'Order approval, GST invoices, dispatches & dispatches' },
    { role: 'Field Salesman A', email: 'salesman.a@factoryflow.local', color: 'border-emerald-500 bg-emerald-50 text-emerald-900', desc: 'Mobile order entry & customer sales (Retailer A)' },
    { role: 'Field Salesman B', email: 'salesman.b@factoryflow.local', color: 'border-teal-500 bg-teal-50 text-teal-900', desc: 'Field order capture (Distributor B shortage test)' },
    { role: 'Production Supervisor', email: 'supervisor@factoryflow.local', color: 'border-amber-500 bg-amber-50 text-amber-900', desc: 'BOM recipe runs, actual consumption, variance & costing' },
    { role: 'Accountant / Auditor', email: 'auditor@factoryflow.local', color: 'border-purple-500 bg-purple-50 text-purple-900', desc: 'Read-only financial reports, GST summary & audit trail' },
    { role: 'Factory Owner', email: 'owner@factoryflow.local', color: 'border-rose-500 bg-rose-50 text-rose-900', desc: 'Executive dashboard, margins, sales & stock alerts' },
  ];

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30 mb-4">
          <Factory className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-white tracking-tight">FactoryFlow</h2>
        <p className="mt-1 text-xs text-slate-400">
          Integrated Manufacturing, Inventory & Audit Management System
        </p>
        <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-900/60 text-emerald-400 border border-emerald-700/50">
          NIT Trichy CDI Internship Project
        </span>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-xl px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-100">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-xs text-sm focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-xs text-sm focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-xs text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-hidden transition"
            >
              {loading ? 'Authenticating...' : 'Sign In to FactoryFlow'}
            </button>
          </form>

          {/* Quick Demo Accounts for Evaluator */}
          <div className="mt-8 border-t border-slate-200 pt-6">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>1-Click Evaluator Demo Logins</span>
              </span>
              <span className="text-[11px] text-slate-400">Password: Factory@123</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {quickLogins.map((item) => (
                <button
                  key={item.email}
                  type="button"
                  onClick={() => {
                    setEmail(item.email);
                    setPassword('Factory@123');
                  }}
                  className={`text-left p-2.5 rounded-lg border text-xs transition hover:shadow-xs ${item.color}`}
                >
                  <p className="font-bold flex items-center space-x-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{item.role}</span>
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">{item.email}</p>
                  <p className="text-[10px] opacity-80 mt-1 line-clamp-1">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
