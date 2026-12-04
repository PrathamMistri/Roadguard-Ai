import React, { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  trend?: string;
  trendUp?: boolean;
  accentColor?: 'red' | 'amber' | 'green' | 'blue' | 'purple';
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  trendUp,
  accentColor = 'blue',
}) => {
  const accentClasses = {
    red: 'border-l-4 border-l-red-500 group-hover:border-red-500/40',
    amber: 'border-l-4 border-l-amber-500 group-hover:border-amber-500/40',
    green: 'border-l-4 border-l-emerald-500 group-hover:border-emerald-500/40',
    blue: 'border-l-4 border-l-blue-500 group-hover:border-blue-500/40',
    purple: 'border-l-4 border-l-purple-500 group-hover:border-purple-500/40',
  };

  const iconBgClasses = {
    red: 'bg-red-500/10 text-red-400',
    amber: 'bg-amber-500/10 text-amber-400',
    green: 'bg-emerald-500/10 text-emerald-400',
    blue: 'bg-blue-500/10 text-blue-400',
    purple: 'bg-purple-500/10 text-purple-400',
  };

  return (
    <div
      className={`group relative bg-[#131b2e] border border-[#1f2d4a] rounded-xl p-5 shadow-lg transition-all duration-200 hover:bg-[#18233c] hover:shadow-xl ${accentClasses[accentColor]}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-100 font-mono tracking-tight">{value}</span>
            {trend && (
              <span
                className={`text-xs font-medium flex items-center ${
                  trendUp ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {trend}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <div className={`p-3 rounded-lg ${iconBgClasses[accentColor]}`}>{icon}</div>
      </div>
    </div>
  );
};
