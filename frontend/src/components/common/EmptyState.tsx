import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center bg-white rounded-2xl border border-[#EFE2D6] shadow-soft my-4">
      <div className="p-4 bg-[#FFE5CC]/50 text-[#8C4400] rounded-2xl mb-4 border border-[#FFCA99]/40">
        {icon || <Inbox className="w-7 h-7" />}
      </div>
      <h3 className="text-sm font-bold text-[#593412] mb-1">{title}</h3>
      <p className="text-xs text-[#8C7B70] max-w-sm mb-6 leading-relaxed">{description}</p>
      {action && (
        <button
          onClick={action.onClick}
          className="inline-flex items-center px-4 py-2 border border-transparent text-xs font-semibold rounded-lg text-white bg-[#8C4400] hover:bg-[#733700] active:scale-95 transition shadow-sm"
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
