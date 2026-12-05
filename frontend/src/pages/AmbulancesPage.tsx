import React, { useState } from 'react';
import {
  Ambulance,
  Phone,
  Navigation,
  CheckCircle2,
  XCircle,
  Radio,
  Clock,
  Smartphone,
  ShieldAlert,
  Search,
  Filter,
} from 'lucide-react';
import { Ambulance as AmbulanceType, Accident } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { DriverMobileView } from '../components/driver/DriverMobileView';
import { ambulancesApi, dispatchApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface AmbulancesPageProps {
  ambulances: AmbulanceType[];
  accidents: Accident[];
  onRefresh: () => void;
  onAmbulancePatched?: (ambulanceId: string, patch: Partial<AmbulanceType>) => void;
  onAccidentPatched?: (accidentId: string, patch: Partial<Accident>) => void;
}

export const AmbulancesPage: React.FC<AmbulancesPageProps> = ({
  ambulances,
  accidents,
  onRefresh,
  onAmbulancePatched,
  onAccidentPatched,
}) => {
  const { user } = useAuth();
  const isDriver = user?.role === 'AMBULANCE_DRIVER';
  const [viewMode, setViewMode] = useState<'FLEET' | 'MOBILE_DRIVER'>(
    isDriver ? 'MOBILE_DRIVER' : 'FLEET'
  );
  const [selectedAmbulanceForDriver, setSelectedAmbulanceForDriver] = useState<AmbulanceType>(
    ambulances[0] || null
  );
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAccidentForDispatch, setSelectedAccidentForDispatch] = useState<string>(
    accidents[0]?.id || ''
  );
  const [isDispatching, setIsDispatching] = useState(false);

  const availableCount = ambulances.filter((a) => a.status === 'AVAILABLE').length;
  const dispatchedCount = ambulances.filter((a) =>
    ['DISPATCHED', 'EN_ROUTE', 'TRANSPORTING', 'AT_ACCIDENT_SCENE'].includes(a.status)
  ).length;

  const filteredAmbulances = ambulances.filter((amb) => {
    const matchesSearch =
      amb.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      amb.driver_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      amb.registration_number.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || amb.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleManualDispatch = async (ambId: string) => {
    if (!selectedAccidentForDispatch) {
      alert('Please select an accident to dispatch to');
      return;
    }
    const prevAmbStatus = ambulances.find((a) => a.id === ambId)?.status;
    onAmbulancePatched?.(ambId, { status: 'DISPATCHED' });
    onAccidentPatched?.(selectedAccidentForDispatch, {
      status: 'AMBULANCE_ASSIGNED',
      assigned_ambulance_id: ambId,
    });

    setIsDispatching(true);
    try {
      await dispatchApi.create(selectedAccidentForDispatch, ambId);
    } catch (e) {
      console.error(e);
      if (prevAmbStatus) onAmbulancePatched?.(ambId, { status: prevAmbStatus });
      onRefresh();
    } finally {
      setIsDispatching(false);
    }
  };

  const handleQuickStatusChange = async (ambId: string, status: AmbulanceType['status']) => {
    const prevStatus = ambulances.find((a) => a.id === ambId)?.status;
    onAmbulancePatched?.(ambId, { status });
    try {
      await ambulancesApi.updateStatus(ambId, status);
    } catch (e) {
      console.error(e);
      if (prevStatus) onAmbulancePatched?.(ambId, { status: prevStatus });
      onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Fleet Header */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Ambulance className="w-5 h-5 text-blue-500" />
              Emergency Ambulance Fleet & Dispatch Coordination
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live GPS telemetry, nearest-unit proximity ranking, and mobile driver integration
            </p>
          </div>

          {/* View Mode Toggle (Drivers only see Mobile Driver Interface; Admin/Operator can view Fleet) */}
          {!isDriver && (
            <div className="flex items-center gap-2 bg-[#0b1120] p-1.5 rounded-xl border border-[#1f2d4a]">
              <button
                onClick={() => setViewMode('FLEET')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === 'FLEET'
                    ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Fleet Command View
              </button>
              {user?.role === 'ADMIN' && (
                <button
                  onClick={() => setViewMode('MOBILE_DRIVER')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    viewMode === 'MOBILE_DRIVER'
                      ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Driver Mobile Interface
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quick Fleet Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#0b1120] p-3 rounded-xl border border-[#1f2d4a]">
            <span className="text-[10px] uppercase text-slate-400 font-semibold block">Total Fleet</span>
            <span className="font-mono font-bold text-lg text-white">{ambulances.length} Units</span>
          </div>
          <div className="bg-[#0b1120] p-3 rounded-xl border border-[#1f2d4a]">
            <span className="text-[10px] uppercase text-slate-400 font-semibold block">Available Now</span>
            <span className="font-mono font-bold text-lg text-emerald-400">{availableCount} Units</span>
          </div>
          <div className="bg-[#0b1120] p-3 rounded-xl border border-[#1f2d4a]">
            <span className="text-[10px] uppercase text-slate-400 font-semibold block">Active Dispatch</span>
            <span className="font-mono font-bold text-lg text-blue-400">{dispatchedCount} Units</span>
          </div>
          <div className="bg-[#0b1120] p-3 rounded-xl border border-[#1f2d4a]">
            <span className="text-[10px] uppercase text-slate-400 font-semibold block">Avg Arrival ETA</span>
            <span className="font-mono font-bold text-lg text-amber-400">6.8 mins</span>
          </div>
        </div>
      </div>

      {viewMode === 'MOBILE_DRIVER' ? (
        /* DRIVER MOBILE INTERFACE (Prompt Section 6 Requirement) */
        <div className="py-6">
          <div className="max-w-md mx-auto mb-4 text-center">
            <span className="text-xs text-slate-400">
              Select vehicle to simulate driver interface:
            </span>
            <select
              value={selectedAmbulanceForDriver?.id}
              onChange={(e) => {
                const found = ambulances.find((a) => a.id === e.target.value);
                if (found) setSelectedAmbulanceForDriver(found);
              }}
              className="mt-1 bg-[#131b2e] border border-[#1f2d4a] rounded-xl px-3 py-1.5 text-xs text-white"
            >
              {ambulances.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.id} — {a.driver_name} ({a.status})
                </option>
              ))}
            </select>
          </div>
          <DriverMobileView
            ambulance={selectedAmbulanceForDriver}
            assignedAccident={accidents[0]}
            onRefresh={onRefresh}
            onAmbulancePatched={onAmbulancePatched}
          />
        </div>
      ) : (
        /* FLEET COMMAND VIEW */
        <div className="space-y-6">
          {/* Dispatch Control Bar */}
          <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-300">Target Incident for Manual Dispatch:</span>
              <select
                value={selectedAccidentForDispatch}
                onChange={(e) => setSelectedAccidentForDispatch(e.target.value)}
                className="bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500/50"
              >
                {accidents.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.id} - {acc.address.slice(0, 35)}... ({acc.severity})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter driver or reg..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-[#0b1120] border border-[#1f2d4a] rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="DISPATCHED">Dispatched</option>
                <option value="EN_ROUTE">En Route</option>
                <option value="OFFLINE">Offline</option>
              </select>
            </div>
          </div>

          {/* Ambulances Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredAmbulances.map((amb) => (
              <div
                key={amb.id}
                className="bg-[#131b2e] border border-[#1f2d4a] hover:border-blue-500/40 rounded-2xl p-5 shadow-xl transition-all duration-150 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-[#1f2d4a] pb-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold">
                        <Ambulance className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-mono font-bold text-sm text-white block">{amb.id}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{amb.registration_number}</span>
                      </div>
                    </div>
                    <StatusBadge status={amb.status} size="sm" />
                  </div>

                  <div className="space-y-2 text-xs text-slate-300">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Driver:</span>
                      <strong className="text-white">{amb.driver_name}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Phone:</span>
                      <span className="font-mono text-slate-200">{amb.driver_contact_number}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Unit Type:</span>
                      <span className="text-blue-400 font-semibold">{amb.ambulance_type}</span>
                    </div>
                    {amb.equipment_details && (
                      <div className="pt-2 border-t border-[#1f2d4a] text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-300 block mb-0.5">Equipment:</span>
                        <p className="line-clamp-2">{amb.equipment_details}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-[#1f2d4a] flex items-center gap-2">
                  {amb.status === 'AVAILABLE' ? (
                    <button
                      onClick={() => handleManualDispatch(amb.id)}
                      disabled={isDispatching}
                      className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 rounded-xl text-xs transition-colors shadow-md"
                    >
                      Dispatch to Case
                    </button>
                  ) : (
                    <button
                      onClick={() => handleQuickStatusChange(amb.id, 'AVAILABLE')}
                      className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-2 rounded-xl text-xs transition-colors border border-slate-700"
                    >
                      Reset to Available
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
