import React from 'react';
import { AccidentSeverity } from '../../types';

interface SeverityBadgeProps {
  severity: AccidentSeverity | string;
  size?: 'sm' | 'md' | 'lg';
}

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity, size = 'md' }) => {
  let badgeStyle = 'bg-slate-800 text-slate-300 border-slate-700';

  switch (severity?.toUpperCase()) {
    case 'CRITICAL':
      badgeStyle = 'bg-red-500/15 text-red-400 border-red-500/40 shadow-[0_0_12px_rgba(239,68,68,0.25)]';
      break;
    case 'HIGH':
      badgeStyle = 'bg-amber-500/15 text-amber-400 border-amber-500/40 shadow-[0_0_10px_rgba(245,158,11,0.2)]';
      break;
    case 'MEDIUM':
      badgeStyle = 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30';
      break;
    case 'LOW':
      badgeStyle = 'bg-blue-500/15 text-blue-300 border-blue-500/30';
      break;
    default:
      badgeStyle = 'bg-slate-800 text-slate-300 border-slate-700';
  }

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 font-semibold',
    md: 'text-xs px-2.5 py-1 font-semibold tracking-wide',
    lg: 'text-sm px-3 py-1.5 font-bold tracking-wider',
  };

  return (
    <span
      className={`inline-flex items-center uppercase rounded border font-mono ${badgeStyle} ${sizeClasses[size]}`}
    >
      {severity}
    </span>
  );
};
