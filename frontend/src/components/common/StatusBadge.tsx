import React from 'react';
import { AccidentStatus, AmbulanceStatus } from '../../types';

interface StatusBadgeProps {
  status: AccidentStatus | AmbulanceStatus | string;
  size?: 'sm' | 'md' | 'lg';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  let colorClass = 'bg-slate-800 text-slate-300 border-slate-700';
  let dotClass = 'bg-slate-400';

  // Accident Statuses
  if (status === 'DETECTED' || status === 'VERIFICATION_PENDING') {
    colorClass = 'bg-amber-950/60 text-amber-300 border-amber-800/80';
    dotClass = 'bg-amber-400 animate-pulse';
  } else if (status === 'VERIFIED' || status === 'AMBULANCE_REQUESTED' || status === 'AMBULANCE_ASSIGNED') {
    colorClass = 'bg-red-950/60 text-red-300 border-red-800/80';
    dotClass = 'bg-red-500 animate-pulse';
  } else if (status === 'AMBULANCE_EN_ROUTE' || status === 'ARRIVED_AT_SCENE' || status === 'PATIENT_TRANSPORTING') {
    colorClass = 'bg-blue-950/60 text-blue-300 border-blue-800/80';
    dotClass = 'bg-blue-400 animate-pulse';
  } else if (status === 'RESOLVED') {
    colorClass = 'bg-emerald-950/60 text-emerald-300 border-emerald-800/80';
    dotClass = 'bg-emerald-400';
  } else if (status === 'FALSE_ALARM') {
    colorClass = 'bg-slate-900 text-slate-400 border-slate-800';
    dotClass = 'bg-slate-500';
  }

  // Ambulance Statuses
  else if (status === 'AVAILABLE') {
    colorClass = 'bg-emerald-950/60 text-emerald-300 border-emerald-800/80';
    dotClass = 'bg-emerald-400';
  } else if (status === 'DISPATCHED' || status === 'EN_ROUTE' || status === 'TRANSPORTING') {
    colorClass = 'bg-blue-950/60 text-blue-300 border-blue-800/80';
    dotClass = 'bg-blue-400 animate-pulse';
  } else if (status === 'AT_ACCIDENT_SCENE' || status === 'PATIENT_ONBOARD') {
    colorClass = 'bg-amber-950/60 text-amber-300 border-amber-800/80';
    dotClass = 'bg-amber-400';
  } else if (status === 'OFFLINE') {
    colorClass = 'bg-slate-900 text-slate-500 border-slate-800';
    dotClass = 'bg-slate-600';
  }

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1.5',
  };

  const formattedText = status.replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border shadow-sm ${colorClass} ${sizeClasses[size]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
      {formattedText}
    </span>
  );
};
