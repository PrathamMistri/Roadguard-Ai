import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  AlertTriangle,
  MapPin,
  Clock,
  ShieldAlert,
  CheckCircle,
  XCircle,
  Ambulance,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { Accident, AccidentSeverity, AccidentStatus } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { Modal } from '../components/common/Modal';
import { accidentsApi, dispatchApi } from '../services/api';

interface AccidentsPageProps {
  accidents: Accident[];
  onSelectAccident: (accident: Accident) => void;
  onRefresh: () => void;
  onAccidentPatched?: (accidentId: string, patch: Partial<Accident>) => void;
}

export const AccidentsPage: React.FC<AccidentsPageProps> = ({
  accidents,
  onSelectAccident,
  onRefresh,
  onAccidentPatched,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedAccident, setSelectedAccident] = useState<Accident | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const filteredAccidents = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return accidents.filter((acc) => {
      const matchesSearch =
        !term ||
        acc.id.toLowerCase().includes(term) ||
        acc.address.toLowerCase().includes(term);
      const matchesSeverity = severityFilter === 'ALL' || acc.severity === severityFilter;
      const matchesStatus = statusFilter === 'ALL' || acc.status === statusFilter;
      return matchesSearch && matchesSeverity && matchesStatus;
    });
  }, [accidents, searchTerm, severityFilter, statusFilter]);

  const handleVerify = async (accId: string, confirmed: boolean) => {
    const prevStatus = selectedAccident?.id === accId ? selectedAccident.status : undefined;
    const optimisticStatus: AccidentStatus = confirmed ? 'VERIFIED' : 'FALSE_ALARM';

    if (selectedAccident && selectedAccident.id === accId) {
      setSelectedAccident({ ...selectedAccident, status: optimisticStatus });
    }
    onAccidentPatched?.(accId, { status: optimisticStatus });

    setIsUpdating(true);
    try {
      const resp = await accidentsApi.verify(accId, confirmed);
      if (resp.data) {
        onAccidentPatched?.(accId, resp.data);
        if (selectedAccident && selectedAccident.id === accId) {
          setSelectedAccident(resp.data);
        }
      }
    } catch (e) {
      console.error(e);
      if (prevStatus) {
        onAccidentPatched?.(accId, { status: prevStatus });
        if (selectedAccident && selectedAccident.id === accId) {
          setSelectedAccident({ ...selectedAccident, status: prevStatus });
        }
      }
      onRefresh();
    } finally {
      setIsUpdating(false);
    }
  };

  const handleStatusChange = async (accId: string, newStatus: AccidentStatus) => {
    const prevStatus = selectedAccident?.id === accId ? selectedAccident.status : undefined;

    if (selectedAccident && selectedAccident.id === accId) {
      setSelectedAccident({ ...selectedAccident, status: newStatus });
    }
    onAccidentPatched?.(accId, { status: newStatus });

    setIsUpdating(true);
    try {
      const resp = await accidentsApi.update(accId, { status: newStatus });
      if (resp.data) {
        onAccidentPatched?.(accId, resp.data);
      }
    } catch (e) {
      console.error(e);
      if (prevStatus) {
        onAccidentPatched?.(accId, { status: prevStatus });
        if (selectedAccident && selectedAccident.id === accId) {
          setSelectedAccident({ ...selectedAccident, status: prevStatus });
        }
      }
      onRefresh();
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search and Filters Header */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              Incident Registry & Emergency Case Management
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Comprehensive accident records, AI confidence telemetry, and response coordination
            </p>
          </div>
          <span className="font-mono text-xs text-slate-300 bg-[#0b1120] px-3 py-1.5 rounded-xl border border-[#1f2d4a]">
            Total Cases: <strong>{filteredAccidents.length}</strong> / {accidents.length}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Search by ID (e.g. RG-2026-001) or address..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#0b1120] border border-[#1f2d4a] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500/50"
            />
          </div>

          {/* Severity Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-medium">Severity:</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="flex-1 bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500/50"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500/50"
            >
              <option value="ALL">All Statuses</option>
              <option value="DETECTED">Detected</option>
              <option value="VERIFIED">Verified</option>
              <option value="AMBULANCE_EN_ROUTE">Ambulance En Route</option>
              <option value="ARRIVED_AT_SCENE">Arrived At Scene</option>
              <option value="PATIENT_TRANSPORTING">Patient Transporting</option>
              <option value="RESOLVED">Resolved</option>
              <option value="FALSE_ALARM">False Alarm</option>
            </select>
          </div>
        </div>
      </div>

      {/* Accidents Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredAccidents.map((acc) => (
          <div
            key={acc.id}
            onClick={() => setSelectedAccident(acc)}
            className="group bg-[#131b2e] hover:bg-[#18233c] border border-[#1f2d4a] hover:border-red-500/40 rounded-2xl p-5 shadow-xl cursor-pointer transition-all duration-200 flex flex-col justify-between"
          >
            <div>
              {/* Card Header */}
              <div className="flex items-center justify-between mb-3 border-b border-[#1f2d4a] pb-2.5">
                <span className="font-mono font-bold text-sm text-slate-100 group-hover:text-red-400 transition-colors">
                  {acc.id}
                </span>
                <SeverityBadge severity={acc.severity} size="sm" />
              </div>

              {/* Snapshot Thumbnail */}
              <div className="w-full h-36 rounded-xl overflow-hidden bg-black/60 mb-3 border border-[#1f2d4a] relative">
                <img
                  src={acc.snapshot_url || '/uploads/accidents/default.jpg'}
                  alt={acc.id}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=600&q=80';
                  }}
                />
                <div className="absolute bottom-2 right-2 bg-black/80 px-2 py-0.5 rounded text-[10px] font-mono text-amber-300">
                  AI: {acc.ai_confidence}%
                </div>
              </div>

              {/* Address & Meta */}
              <p className="text-xs font-semibold text-slate-200 line-clamp-2 mb-2">{acc.address}</p>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-3">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>{new Date(acc.timestamp).toLocaleString()}</span>
              </div>
            </div>

            {/* Card Footer */}
            <div className="pt-3 border-t border-[#1f2d4a] flex items-center justify-between">
              <StatusBadge status={acc.status} size="sm" />
              <span className="text-xs text-slate-400 flex items-center gap-1 group-hover:text-white transition-colors">
                View Details <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* FULL ACCIDENT DETAILS & TRIAGE MODAL */}
      {selectedAccident && (
        <Modal
          isOpen={!!selectedAccident}
          onClose={() => setSelectedAccident(null)}
          title={`Accident Incident: ${selectedAccident.id}`}
          subtitle={`Location: ${selectedAccident.address}`}
          maxWidth="4xl"
        >
          <div className="space-y-6">
            {/* Top Stat Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a]">
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-semibold block">Severity</span>
                <SeverityBadge severity={selectedAccident.severity} size="md" />
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-semibold block">Current Status</span>
                <StatusBadge status={selectedAccident.status} size="md" />
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-semibold block">AI Confidence</span>
                <span className="font-mono font-bold text-amber-400 text-lg">{selectedAccident.ai_confidence}%</span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-semibold block">Vehicles</span>
                <span className="font-mono font-bold text-white text-lg">{selectedAccident.vehicle_count} Involved</span>
              </div>
            </div>

            {/* Snapshot & Response Workflow */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl overflow-hidden border border-[#1f2d4a] bg-black aspect-video relative">
                <img
                  src={selectedAccident.snapshot_url}
                  alt={selectedAccident.id}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80';
                  }}
                />
                <div className="absolute top-2 left-2 bg-black/80 px-2 py-0.5 rounded text-[10px] font-mono text-red-400 border border-red-500/40">
                  AI VISION CCTV SNAPSHOT
                </div>
              </div>

              {/* Coordinates and Assignments */}
              <div className="bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a] space-y-3 text-xs">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 font-semibold block">GPS Coordinates</span>
                  <p className="font-mono text-slate-200 mt-0.5">
                    {selectedAccident.latitude.toFixed(5)}, {selectedAccident.longitude.toFixed(5)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 font-semibold block">Assigned Ambulance</span>
                  <div className="flex items-center gap-2 mt-1">
                    <Ambulance className="w-4 h-4 text-blue-400" />
                    <span className="font-bold text-white">
                      {selectedAccident.assigned_ambulance_id || 'No Ambulance Assigned'}
                    </span>
                  </div>
                </div>
                {selectedAccident.details && (
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 font-semibold block">Incident Details</span>
                    <p className="mt-1 text-slate-300 leading-relaxed bg-[#131b2e] p-2.5 rounded-lg border border-[#1f2d4a]">
                      {selectedAccident.details}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Operator Actions Bar */}
            <div className="bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-300">Operator Incident Actions:</span>
              <div className="flex flex-wrap items-center gap-2">
                {selectedAccident.status === 'DETECTED' && (
                  <button
                    onClick={() => handleVerify(selectedAccident.id, true)}
                    disabled={isUpdating}
                    className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-md"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Verify & Dispatch
                  </button>
                )}
                {selectedAccident.status !== 'RESOLVED' && selectedAccident.status !== 'FALSE_ALARM' && (
                  <button
                    onClick={() => handleStatusChange(selectedAccident.id, 'RESOLVED')}
                    disabled={isUpdating}
                    className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-md"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Mark Resolved
                  </button>
                )}
                <button
                  onClick={() => handleVerify(selectedAccident.id, false)}
                  disabled={isUpdating}
                  className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-700 transition-colors"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Mark False Alarm
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
