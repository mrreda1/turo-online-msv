import { useMemo, useState } from 'react';

/**
 * columns: [{ key, label, render?(row), sortValue?(row), sortable?, align?, className? }]
 */
export default function DataTable({ columns, rows, rowKey = 'id', empty, pageSize = 25, initialSort }) {
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const val = col.sortValue || ((r) => r[col.key]);
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
      return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
  }, [rows, columns, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const slice = sorted.slice(current * pageSize, (current + 1) * pageSize);

  const toggle = (key) =>
    setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            {columns.map((c) => {
              const sortable = c.sortable !== false && c.label;
              const active = sort?.key === c.key;
              return (
                <th key={c.key} className={c.className} style={{ textAlign: c.align }} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {sortable ? (
                    <button className={`th-btn${active ? ' on' : ''}`} onClick={() => toggle(c.key)}>
                      {c.label}
                      <span className="th-arrow" aria-hidden="true">{active ? (sort.dir === 'asc' ? '▲' : '▼') : ''}</span>
                    </button>
                  ) : c.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {slice.map((r) => (
            <tr key={r[rowKey]}>
              {columns.map((c) => (
                <td key={c.key} className={c.className} style={{ textAlign: c.align }}>{c.render ? c.render(r) : r[c.key]}</td>
              ))}
            </tr>
          ))}
          {!slice.length && <tr><td colSpan={columns.length} className="tbl-empty">{empty || 'Nothing here yet.'}</td></tr>}
        </tbody>
      </table>
      {sorted.length > pageSize && (
        <div className="tbl-foot">
          <span>{current * pageSize + 1} to {Math.min((current + 1) * pageSize, sorted.length)} of {sorted.length}</span>
          <span className="tbl-pager">
            <button className="btn small" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
            <button className="btn small" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
          </span>
        </div>
      )}
    </div>
  );
}
