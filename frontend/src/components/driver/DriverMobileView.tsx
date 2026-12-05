import React, { useState } from 'react';
import {
  Ambulance,
  Phone,
  Navigation,
  CheckCircle,
  XCircle,
  MapPin,
  Clock,
  ShieldAlert,
  Radio,
  Share2,
} from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { SeverityBadge } from '../common/SeverityBadge';
import { ambulancesApi, dispatchApi } from '../../services/api';

interface DriverMobileViewProps {
  ambulance: any;
  assignedAccident?: any;
  onRefresh: () => void;
  onAmbulancePatched?: (ambulanceId: string, patch: any) => void;
}

export const DriverMobileView: React.FC<DriverMobileViewProps> = ({
  ambulance,
  assignedAccident,
  onRefresh,
  onAmbulancePatched,
}) => {
  const [currentStatus, setCurrentStatus] = useState(ambulance?.status || 'AVAILABLE');
  const [isUpdating, setIsUpdating] = useState(false);
  const [gpsSimulating, setGpsSimulating] = useState(false);

  const handleStatusUpdate = async (status: string) => {
    const prev = currentStatus;
    setCurrentStatus(status);
    if (ambulance) onAmbulancePatched?.(ambulance.id, { status });
    setIsUpdating(true);
    try {
      if (ambulance) {
        await ambulancesApi.updateStatus(ambulance.id, status);
      }
    } catch (e) {
      console.error(e);
      setCurrentStatus(prev);
      if (ambulance) onAmbulancePatched?.(ambulance.id, { status: prev });
      onRefresh();
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSimulateGps = async () => {
    setGpsSimulating(true);
    try {
      if (ambulance) {
        // Slight movement simulation toward accident
        const newLat = ambulance.latitude + (Math.random() - 0.5) * 0.003;
        const newLon = ambulance.longitude + (Math.random() - 0.5) * 0.003;
        await ambulancesApi.updateLocation(ambulance.id, newLat, newLon);
        onRefresh();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(() => setGpsSimulating(false), 800);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-[#0b1120] border-4 border-[#1f2d4a] rounded-[36px] overflow-hidden shadow-2xl relative text-slate-100 font-sans">
      {/* Phone Notch */}
      <div className="bg-[#090d16] pt-3 pb-2 px-6 flex items-center justify-between border-b border-[#1f2d4a]">
        <span className="font-mono text-xs font-bold text-slate-400">18:32</span>
        <div className="w-20 h-4 bg-black rounded-full" />
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
          <span>5G</span>
        </div>
      </div>

      {/* Driver App Header */}
      <div className="p-4 bg-[#131b2e] border-b border-[#1f2d4a] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 font-bold">
            <Ambulance className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-white">
              {ambulance?.id || 'AMB-MH-01'}
            </h3>
            <p className="text-[11px] text-slate-400">
              Driver: {ambulance?.driver_name || 'Sunil Tawde'}
            </p>
          </div>
        </div>
        <StatusBadge status={currentStatus} size="sm" />
      </div>

      <div className="p-5 space-y-5">
        {/* Active Emergency Dispatch Card */}
        {assignedAccident ? (
          <div className="bg-[#18233c] border-2 border-red-500/50 rounded-2xl p-4 shadow-[0_0_20px_rgba(239,68,68,0.2)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-red-400 bg-red-500/10 px-2.5 py-0.5 rounded-full border border-red-500/30 font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                ACTIVE EMERGENCY
              </span>
              <SeverityBadge severity={assignedAccident.severity} size="sm" />
            </div>

            <div>
              <span className="font-mono font-bold text-sm text-white">{assignedAccident.id}</span>
              <p className="text-xs font-semibold text-slate-200 mt-1">{assignedAccident.address}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-[#0b1120] p-2.5 rounded-xl border border-[#1f2d4a]">
              <div>
                <span className="text-[10px] text-slate-400 block">Estimated Distance</span>
                <strong className="text-white font-mono">3.4 km</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Estimated ETA</span>
                <strong className="text-emerald-400 font-mono">6.8 mins</strong>
              </div>
            </div>

            {/* Google Maps Directions Button */}
            <a
              href={`https://www.google.com/maps?q=${assignedAccident.latitude},${assignedAccident.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 rounded-xl text-xs shadow-md transition-colors"
            >
              <Navigation className="w-4 h-4" />
              Navigate with Google Maps
            </a>
          </div>
        ) : (
          <div className="p-4 bg-[#131b2e] border border-[#1f2d4a] rounded-2xl text-center space-y-2">
            <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block animate-pulse" />
            <h4 className="text-sm font-bold text-white">Standby: Available for Dispatch</h4>
            <p className="text-xs text-slate-400">
              Stationed in Mumbai sector. Ready to receive high-priority AI accident dispatch alerts.
            </p>
          </div>
        )}

        {/* Driver Quick Status Update Controls */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            Update Vehicle Status (Driver Actions)
          </span>
          <div className="grid grid-cols-2 gap-2">
            {[
              { status: 'AVAILABLE', label: 'Available / Base', color: 'hover:border-emerald-500' },
              { status: 'EN_ROUTE', label: 'En Route to Scene', color: 'hover:border-blue-500' },
              { status: 'AT_ACCIDENT_SCENE', label: 'Arrived at Scene', color: 'hover:border-amber-500' },
              { status: 'PATIENT_ONBOARD', label: 'Patient Onboard', color: 'hover:border-purple-500' },
              { status: 'TRANSPORTING', label: 'Patient Transporting', color: 'hover:border-indigo-500' },
            ].map((s) => (
              <button
                key={s.status}
                onClick={() => handleStatusUpdate(s.status)}
                disabled={isUpdating}
                className={`p-2.5 rounded-xl text-xs font-semibold text-left transition-all border ${
                  currentStatus === s.status
                    ? 'bg-blue-600/30 border-blue-500 text-white shadow-md'
                    : `bg-[#131b2e] border-[#1f2d4a] text-slate-300 ${s.color}`
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Driver GPS Sharing Button */}
        <button
          onClick={handleSimulateGps}
          disabled={gpsSimulating}
          className="w-full flex items-center justify-center gap-2 bg-[#131b2e] hover:bg-[#18233c] border border-[#1f2d4a] text-xs font-semibold py-2.5 rounded-xl text-slate-300 transition-colors"
        >
          <Share2 className={`w-3.5 h-3.5 ${gpsSimulating ? 'animate-spin text-blue-400' : 'text-slate-400'}`} />
          {gpsSimulating ? 'Broadcasting GPS Telemetry...' : 'Transmit Live GPS Coordinates'}
        </button>
      </div>

      {/* Phone Bottom Home Indicator */}
      <div className="bg-[#090d16] py-3 flex justify-center border-t border-[#1f2d4a]">
        <div className="w-32 h-1 bg-slate-600 rounded-full" />
      </div>
    </div>
  );
};
