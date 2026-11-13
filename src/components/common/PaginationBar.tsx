import React from 'react';
import { Loader2 } from 'lucide-react';

export interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  itemCountOnPage: number;
  onPageChange: (page: number) => void;
  entityName?: string;
  isLoading?: boolean;
  className?: string;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage,
  itemCountOnPage,
  onPageChange,
  entityName = 'item',
  isLoading = false,
  className = '',
}) => {
  if (totalItems <= 0) return null;

  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min((currentPage - 1) * itemsPerPage + itemCountOnPage, totalItems);

  return (
    <div
      className={`px-4 py-3 bg-slate-50/80 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 ${className}`}
    >
      <div className="flex items-center gap-2">
        {isLoading && <Loader2 size={13} className="animate-spin text-teal-700" />}
        <span>
          Menampilkan <span className="font-bold text-slate-900">{startItem}</span>–
          <span className="font-bold text-slate-900">{endItem}</span> dari{' '}
          <span className="font-bold text-slate-900">{totalItems}</span> {entityName}
        </span>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1 || isLoading}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors cursor-pointer min-h-[36px] flex items-center gap-1"
          >
            &larr; Sebelumnya
          </button>
          <div className="px-2 font-semibold text-slate-700">
            Hal. {currentPage} / {totalPages}
          </div>
          <button
            type="button"
            disabled={currentPage >= totalPages || isLoading}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors cursor-pointer min-h-[36px] flex items-center gap-1"
          >
            Berikutnya &rarr;
          </button>
        </div>
      )}
    </div>
  );
};
