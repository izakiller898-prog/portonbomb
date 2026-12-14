import React from 'react';
import { Loader2 } from 'lucide-react';

export const LoadingSpinner: React.FC<{ message?: string; className?: string }> = ({
  message = 'Cargando datos...',
  className = '',
}) => {
  return (
    <div className={`flex flex-col items-center justify-center p-12 text-[#8C7B70] ${className}`}>
      <div className="relative mb-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#8C4400]" />
      </div>
      <p className="text-xs font-semibold text-[#593412] tracking-wide">{message}</p>
    </div>
  );
};
