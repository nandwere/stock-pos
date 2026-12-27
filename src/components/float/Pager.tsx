import type { Paged } from '@/lib/hooks/use-float';

export function Pager({ total, page, pages, pageSize, onPage }: Paged & { onPage: (p: number) => void }) {
  if (total === 0) return null;
  const btn = 'px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-white';
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap pt-3 text-sm text-gray-500">
      <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}
