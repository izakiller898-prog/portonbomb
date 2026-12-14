import React from 'react';
import { getStatusConfig, getSeverityConfig, getAlertStatusConfig } from '../../lib/utils';
import { CheckCircle2, AlertTriangle, AlertOctagon, WifiOff, HelpCircle } from 'lucide-react';

interface StatusBadgeProps {
  status?: string;
  severity?: string;
  alertStatus?: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  severity,
  alertStatus,
  className = '',
}) => {
  if (severity) {
    const config = getSeverityConfig(severity);
    let badgeColors = 'bg-[#FFE5CC] text-[#8C4400] border-[#FFCA99]';
    if (severity === 'CRITICAL') {
      badgeColors = 'bg-red-50 text-red-800 border-red-200';
    } else if (severity === 'WARNING') {
      badgeColors = 'bg-[#FFF3E8] text-[#8C4400] border-[#FFCA99]';
    } else if (severity === 'INFO') {
      badgeColors = 'bg-blue-50 text-blue-800 border-blue-200';
    }

    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeColors} ${className}`}
      >
        {severity === 'CRITICAL' && <AlertOctagon className="w-3 h-3 mr-1 text-red-600" />}
        {severity === 'WARNING' && <AlertTriangle className="w-3 h-3 mr-1 text-[#8C4400]" />}
        {severity === 'INFO' && <CheckCircle2 className="w-3 h-3 mr-1 text-blue-600" />}
        {config.label}
      </span>
    );
  }

  if (alertStatus) {
    const config = getAlertStatusConfig(alertStatus);
    let alertColors = 'bg-[#FFE5CC] text-[#593412] border-[#FFCA99]';
    if (alertStatus === 'OPEN') {
      alertColors = 'bg-red-50 text-red-800 border-red-200';
    } else if (alertStatus === 'ACKNOWLEDGED') {
      alertColors = 'bg-[#FFE5CC] text-[#8C4400] border-[#FFCA99]';
    } else if (alertStatus === 'RESOLVED') {
      alertColors = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    }

    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${alertColors} ${className}`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
            alertStatus === 'OPEN'
              ? 'bg-red-500'
              : alertStatus === 'ACKNOWLEDGED'
              ? 'bg-[#F2A761]'
              : 'bg-emerald-500'
          }`}
        />
        {config.label}
      </span>
    );
  }

  const config = getStatusConfig(status || 'no_data');
  let statusColors = 'bg-stone-50 text-stone-700 border-stone-200';
  if (status === 'normal') {
    statusColors = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  } else if (status === 'warning') {
    statusColors = 'bg-[#FFF3E8] text-[#8C4400] border-[#FFCA99]';
  } else if (status === 'critical') {
    statusColors = 'bg-red-50 text-red-800 border-red-200';
  } else if (status === 'offline') {
    statusColors = 'bg-stone-100 text-stone-600 border-stone-200';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${statusColors} ${className}`}
    >
      {status === 'normal' && <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />}
      {status === 'warning' && <AlertTriangle className="w-3 h-3 mr-1 text-[#8C4400]" />}
      {status === 'critical' && <AlertOctagon className="w-3 h-3 mr-1 text-red-600" />}
      {status === 'offline' && <WifiOff className="w-3 h-3 mr-1 text-stone-500" />}
      {(!status || status === 'no_data') && <HelpCircle className="w-3 h-3 mr-1 text-stone-400" />}
      {config.label}
    </span>
  );
};
