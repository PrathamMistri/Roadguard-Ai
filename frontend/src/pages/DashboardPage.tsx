import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Ambulance,
  Clock,
  Activity,
  CheckCircle2,
  TrendingUp,
  MapPin,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { StatCard } from '../components/common/StatCard';
import { EmergencyMap } from '../components/map/EmergencyMap';
import { StatusBadge } from '../components/common/StatusBadge';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { Modal } from '../components/common/Modal';
import { Accident, Ambulance as AmbulanceType, DashboardStats } from '../types';

interface DashboardPageProps {
  stats: DashboardStats | null;
  accidents: Accident[];
  ambulances: AmbulanceType[];
  onSelectAccident: (accident: Accident) => void;
  onRefresh: () => void;
}

const SEVERITY_COLORS = {
  CRITICAL: '#ef4444',
  HIGH: '#f59e0b',
  MEDIUM: '#eab308',
  LOW: '#3b82f6',
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  stats,
  accidents,
  ambulances,
  onSelectAccident,
}) => {
  const [selectedAccidentForDetail, setSelectedAccidentForDetail] = useState<Accident | null>(null);

  // Calculate severity data for Recharts donut (memoized)
  const severityPieData = useMemo(() => {
    const severityCounts = accidents.reduce((acc, curr) => {
      acc[curr.severity] = (acc[curr.severity] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.keys(severityCounts).map((key) => ({
      name: key,
      value: severityCounts[key],
      color: SEVERITY_COLORS[key as keyof typeof SEVERITY_COLORS] || '#64748b',
    }));
  }, [accidents]);

  // Trend data
  const trendData = useMemo(
    () => [
      { day: 'Mon', incidents: 4, response: 8.2 },
      { day: 'Tue', incidents: 7, response: 7.5 },
      { day: 'Wed', incidents: 5, response: 6.8 },
      { day: 'Thu', incidents: 8, response: 7.9 },
      { day: 'Fri', incidents: 11, response: 8.4 },
      { day: 'Sat', incidents: 9, response: 7.2 },
      { day: 'Sun', incidents: 6, response: 6.4 },
    ],
    []
  );

  const recentAccidents = useMemo(() => accidents.slice(0, 5), [accidents]);

  return (
    <div className="space-y-6">
      {/* DEMO NOTICE BANNER (Strict Requirement from prompt) */}
      <div className="bg-gradient-to-r from-amber-950/40 via-amber-900/20 to-transparent border border-amber-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-amber-200">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span className="font-semibold">DEMO MODE ACTIVE:</span>
          <span className="text-amber-300/80">
            Simulated Mumbai highway feeds and automatic proximity ambulance ranking. Real-time updates active via WebSockets.
          </span>
        </div>
        <span className="font-mono text-[11px] bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/40">
          MUMBAI METRO ZONE
        </span>
      </div>

      {/* TOP 5 STATISTICS CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          title="Total Accidents Today"
          value={stats?.total_accidents_today ?? accidents.length}
          icon={<AlertTriangle className="w-5 h-5" />}
          accentColor="red"
          trend="+12% today"
          trendUp={false}
        />
        <StatCard
          title="Active Emergencies"
          value={stats?.active_emergencies ?? 3}
          icon={<Activity className="w-5 h-5 text-red-400 animate-pulse" />}
          accentColor="red"
          subtitle="Triage & Dispatched"
        />
        <StatCard
          title="Available Ambulances"
          value={stats?.available_ambulances ?? ambulances.filter((a) => a.status === 'AVAILABLE').length}
          icon={<Ambulance className="w-5 h-5" />}
          accentColor="green"
          subtitle="Ready for dispatch"
        />
        <StatCard
          title="Dispatched Ambulances"
          value={stats?.dispatched_ambulances ?? 2}
          icon={<Ambulance className="w-5 h-5 text-blue-400" />}
          accentColor="blue"
          subtitle="En Route / At Scene"
        />
        <StatCard
          title="Avg Response Time"
          value={`${stats?.average_response_time_minutes ?? 7.4}m`}
          icon={<Clock className="w-5 h-5" />}
          accentColor="amber"
          trend="-1.2m vs avg"
          trendUp={true}
        />
      </div>

      {/* MAP AND LIVE RADAR SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Map (takes 2 columns) */}
        <div className="lg:col-span-2 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-red-500" />
              Live Emergency Operations Map
            </h2>
            <span className="text-xs text-slate-400 font-mono">
              {accidents.length} incidents logged | {ambulances.length} ambulances tracking
            </span>
          </div>
          <EmergencyMap
            accidents={accidents}
            ambulances={ambulances}
            onSelectAccident={(acc) => {
              setSelectedAccidentForDetail(acc);
              onSelectAccident(acc);
            }}
            height="500px"
          />
        </div>

        {/* Recent Emergency Activity Panel */}
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 flex flex-col justify-between shadow-xl">
          <div>
            <div className="flex items-center justify-between border-b border-[#1f2d4a] pb-3 mb-4">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-400" />
                Recent Incidents Stream
              </h3>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                LIVE FEED
              </span>
            </div>

            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
              {recentAccidents.map((acc) => (
                <div
                  key={acc.id}
                  onClick={() => setSelectedAccidentForDetail(acc)}
                  className="p-3 bg-[#0b1120] hover:bg-[#18233c] border border-[#1f2d4a] rounded-xl cursor-pointer transition-all duration-150 hover:border-red-500/40 group"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono font-bold text-xs text-slate-200 group-hover:text-red-400 transition-colors">
                      {acc.id}
                    </span>
                    <SeverityBadge severity={acc.severity} size="sm" />
                  </div>
                  <p className="text-xs text-slate-300 font-medium truncate">{acc.address}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
                    <span className="text-amber-400 font-mono font-semibold">
                      AI Conf: {acc.ai_confidence}%
                    </span>
                    <StatusBadge status={acc.status} size="sm" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#1f2d4a] text-center">
            <p className="text-[11px] text-slate-400">
              Click any incident card or map marker for full triage breakdown.
            </p>
          </div>
        </div>
      </div>

      {/* ANALYTICS CHARTS ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend Area Chart */}
        <div className="lg:col-span-2 bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-200">Weekly Accident & Dispatch Trend</h3>
              <p className="text-xs text-slate-400">Incidents logged across Mumbai metropolitan CCTV zones</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Incidents
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Response Time (m)
              </span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="incidentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="responseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1120',
                    borderColor: '#1f2d4a',
                    borderRadius: '8px',
                    color: '#f1f5f9',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="incidents"
                  stroke="#ef4444"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#incidentGrad)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="response"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#responseGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Severity Distribution Donut */}
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-200">Incident Severity Breakdown</h3>
            <p className="text-xs text-slate-400 mb-3">AI Vision multi-signal classifications</p>
            <div className="h-48 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={severityPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                    isAnimationActive={false}
                  >
                    {severityPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1120',
                      borderColor: '#1f2d4a',
                      borderRadius: '8px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-bold font-mono text-white">{accidents.length}</span>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider">Total</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#1f2d4a]">
            {severityPieData.map((s) => (
              <div key={s.name} className="flex items-center gap-2 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                <span>{s.name}:</span>
                <strong className="font-mono text-white ml-auto">{s.value}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ACCIDENT DETAIL POPUP MODAL */}
      {selectedAccidentForDetail && (
        <Modal
          isOpen={!!selectedAccidentForDetail}
          onClose={() => setSelectedAccidentForDetail(null)}
          title={`Emergency Incident: ${selectedAccidentForDetail.id}`}
          subtitle={`Detected at ${new Date(selectedAccidentForDetail.timestamp).toLocaleTimeString()} | Source: ${selectedAccidentForDetail.detection_source}`}
          maxWidth="4xl"
        >
          <div className="space-y-6">
            {/* Header Status & Confidence */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a]">
              <div>
                <span className="text-[10px] uppercase text-slate-400 block font-semibold">Incident Status</span>
                <StatusBadge status={selectedAccidentForDetail.status} size="lg" />
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 block font-semibold">Severity</span>
                <SeverityBadge severity={selectedAccidentForDetail.severity} size="lg" />
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 block font-semibold">AI Confidence Score</span>
                <span className="text-xl font-bold font-mono text-amber-400">
                  {selectedAccidentForDetail.ai_confidence}%
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 block font-semibold">Vehicles Involved</span>
                <span className="text-xl font-bold font-mono text-white">
                  {selectedAccidentForDetail.vehicle_count} Vehicles
                </span>
              </div>
            </div>

            {/* Snapshot & Telemetry */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                  AI Vision Bounding Box Snapshot
                </span>
                <div className="rounded-xl overflow-hidden border border-[#1f2d4a] bg-black aspect-video relative group">
                  <img
                    src={selectedAccidentForDetail.snapshot_url || '/uploads/accidents/default.jpg'}
                    alt="Accident snapshot"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      // Fallback synthetic graphic if image not yet cached
                      (e.target as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80';
                    }}
                  />
                  <div className="absolute top-2 left-2 bg-black/70 px-2 py-0.5 rounded text-[10px] font-mono text-red-400 border border-red-500/40">
                    CCTV EVIDENCE FRAME
                  </div>
                </div>
              </div>

              {/* Location & Response Coordination */}
              <div className="space-y-4 bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a]">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block font-semibold">Location Address</span>
                  <p className="text-sm font-semibold text-white mt-1">{selectedAccidentForDetail.address}</p>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    Coordinates: [{selectedAccidentForDetail.latitude.toFixed(4)}, {selectedAccidentForDetail.longitude.toFixed(4)}]
                  </p>
                </div>

                <div className="border-t border-[#1f2d4a] pt-3">
                  <span className="text-[10px] uppercase text-slate-400 block font-semibold">Assigned Emergency Unit</span>
                  <div className="mt-2">
                    <div className="p-2.5 rounded-lg bg-[#131b2e] border border-blue-500/30">
                      <span className="text-[10px] text-blue-400 font-semibold block">Ambulance</span>
                      <strong className="text-xs font-mono text-white block">
                        {selectedAccidentForDetail.assigned_ambulance_id || 'Seeking Nearest Unit'}
                      </strong>
                    </div>
                  </div>
                </div>

                {selectedAccidentForDetail.details && (
                  <div className="border-t border-[#1f2d4a] pt-3 text-xs text-slate-300">
                    <span className="text-[10px] uppercase text-slate-400 block font-semibold">Diagnostic Multi-Signal Notes</span>
                    <p className="mt-1 text-slate-300 leading-relaxed bg-[#131b2e] p-2.5 rounded-lg border border-[#1f2d4a]">
                      {selectedAccidentForDetail.details}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
