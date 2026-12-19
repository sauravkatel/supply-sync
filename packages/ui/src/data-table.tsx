"use client";

import { useState, type ReactNode } from "react";

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  numeric?: boolean;
  sort?: (a: T, b: T) => number;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  empty = "Nothing here yet.",
  searchBy,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: string;
  searchBy?: (row: T) => string;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>();
  const term = q.trim().toLowerCase();
  let shown = searchBy && term ? rows.filter((r) => searchBy(r).toLowerCase().includes(term)) : rows;
  const by = columns.find((c) => c.key === sort?.key)?.sort;
  if (by && sort) shown = [...shown].sort((a, b) => by(a, b) * sort.dir);
  const toggle = (key: string) => setSort(sort?.key === key ? (sort.dir === 1 ? { key, dir: -1 } : undefined) : { key, dir: 1 });

  return (
    <>
      {searchBy ? (
        <div className="ss-toolbar">
          <input className="ss-input" type="search" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      ) : null}
      <div className="ss-table-wrap">
        <table className="ss-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={c.numeric ? "ss-num" : undefined} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                  {c.sort ? (
                    <button type="button" className="ss-th-sort" onClick={() => toggle(c.key)}>
                      {c.header}
                      {sort?.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? [0, 1, 2, 3].map((i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c.key}>
                        <span className="ss-skel" />
                      </td>
                    ))}
                  </tr>
                ))
              : shown.map((r) => (
                  <tr key={rowKey(r)}>
                    {columns.map((c) => (
                      <td key={c.key} className={c.numeric ? "ss-num" : undefined}>
                        {c.render(r)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
        {!loading && shown.length === 0 ? <p className="ss-empty">{term ? `No matches for "${q.trim()}".` : empty}</p> : null}
      </div>
    </>
  );
}
