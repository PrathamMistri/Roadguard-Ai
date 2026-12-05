import React, { useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  MapPin,
  Clock,
  ShieldAlert,
  Percent,
  Calendar,
  Filter,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';

export const AnalyticsPage: React.FC = () => {
  const [timeRange, setTimeRange] = useState('7d');

  const monthlyTrends = [
    { month: 'Jun', count: 32, resolved: 30 },
    { month: 'Jul', count: 45, resolved: 42 },
    { month: 'Aug', count: 58, resolved: 53 },
    { month: 'Sep', count: 48, resolved: 46 },
    { month: 'Oct', count: 39, resolved: 38 },
    { month: 'Nov', count: 52, resolved: 49 },
  ];

  const hotspots = [
    { location: 'Western Express Highway (Andheri Flyover)', count: 14, risk: 'Critical', speed: '62 km/h' },
    { location: 'Eastern Express Highway (Cadbury Junction)', count: 12, risk: 'Critical', speed: '58 km/h' },
    { location: 'Sion-Trombay Road (Chembur Naka)', count: 11, risk: 'High', speed: '44 km/h' },
    { location: 'BKC Connector Elevated Junction', count: 9, risk: 'High', speed: '48 km/h' },
    { location: 'Dadar TT Circle Flyover Descent', count: 8, risk: 'Medium', speed: '36 km/h' },
    { location: 'SV Road Borivali West Junction', count: 7, risk: 'Medium', speed: '32 km/h' },
  ];

  const responseStages = [
    { stage: 'AI Detection to Operator Verification', time: '38 seconds' },
    { stage: 'Ambulance Dispatch & Acceptance', time: '1.4 minutes' },
    { stage: 'Ambulance Travel to Scene (En Route)', time: '6.8 minutes' },
    { stage: 'On-Scene Trauma Stabilization', time: '14.2 minutes' },
    { stage: 'Patient Medical Transport', time: '9.5 minutes' },
    { stage: 'Total Golden-Hour Resolution Time', time: '32.5 minutes' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-400" />
            Accident Analytics & Emergency Performance Telemetry
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Statistical distribution, hotspot risk analysis, and golden-hour response time auditing
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[#0b1120] p-1.5 rounded-xl border border-[#1f2d4a]">
          {['24h', '7d', '30d', '90d'].map((r) => (
            <button
              key={r}
              onClick={() => setTimeRange(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                timeRange === r
                  ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-slate-400 font-bold">AI Detection Accuracy</span>
            <Percent className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-emerald-400 mt-2">93.4%</div>
          <p className="text-xs text-slate-400 mt-1">Multi-signal collision verification precision rate</p>
        </div>

        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-slate-400 font-bold">Ambulance Fleet Utilization</span>
            <TrendingUp className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-blue-400 mt-2">68.2%</div>
          <p className="text-xs text-slate-400 mt-1">Active coverage across 10 strategic Mumbai hubs</p>
        </div>

        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-slate-400 font-bold">Average Response Delta</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-amber-400 mt-2">7.4 mins</div>
          <p className="text-xs text-slate-400 mt-1">42% faster than conventional emergency telephone calls</p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trend */}
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl">
          <h3 className="text-sm font-bold text-white mb-1">Monthly Accident Frequency vs Resolved</h3>
          <p className="text-xs text-slate-400 mb-4">6-Month historical emergency case volume</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrends}>
                <XAxis dataKey="month" stroke="#64748b" fontSize={12} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1120',
                    borderColor: '#1f2d4a',
                    borderRadius: '8px',
                  }}
                />
                <Bar dataKey="count" fill="#ef4444" radius={[6, 6, 0, 0]} name="Incidents" isAnimationActive={false} />
                <Bar dataKey="resolved" fill="#10b981" radius={[6, 6, 0, 0]} name="Resolved" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Golden Hour Stage Breakdown */}
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white mb-1">Emergency Workflow Stage Timings</h3>
            <p className="text-xs text-slate-400 mb-4">Golden hour dispatch and transport breakdown</p>
            <div className="space-y-3">
              {responseStages.map((stg) => (
                <div
                  key={stg.stage}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-[#0b1120] border border-[#1f2d4a] text-xs"
                >
                  <span className="text-slate-300 font-medium">{stg.stage}</span>
                  <span className="font-mono font-bold text-indigo-400">{stg.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Hotspots Table */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl">
        <h3 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-red-500" />
          High-Risk Accident Hotspots (Mumbai Metro)
        </h3>
        <p className="text-xs text-slate-400 mb-4">Ranked by accident frequency and traffic speed profile</p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1f2d4a] text-slate-400">
                <th className="py-2.5 px-3">Location Corridor</th>
                <th className="py-2.5 px-3">Recorded Incidents</th>
                <th className="py-2.5 px-3">Avg Corridor Speed</th>
                <th className="py-2.5 px-3">Risk Assessment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2d4a] text-slate-200">
              {hotspots.map((h) => (
                <tr key={h.location} className="hover:bg-[#18233c] transition-colors">
                  <td className="py-3 px-3 font-semibold">{h.location}</td>
                  <td className="py-3 px-3 font-mono text-white font-bold">{h.count} cases</td>
                  <td className="py-3 px-3 font-mono text-slate-400">{h.speed}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                        h.risk === 'Critical'
                          ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                          : h.risk === 'High'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'
                      }`}
                    >
                      {h.risk}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
