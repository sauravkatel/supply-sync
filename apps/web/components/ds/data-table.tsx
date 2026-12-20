"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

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
  mobileCard,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: string;
  searchBy?: (row: T) => string;
  mobileCard?: (row: T) => ReactNode;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>();
  const term = q.trim().toLowerCase();
  let shown = searchBy && term ? rows.filter((r) => searchBy(r).toLowerCase().includes(term)) : rows;
  const by = columns.find((c) => c.key === sort?.key)?.sort;
  if (by && sort) shown = [...shown].sort((a, b) => by(a, b) * sort.dir);
  const toggle = (key: string) => setSort(sort?.key === key ? (sort.dir === 1 ? { key, dir: -1 } : undefined) : { key, dir: 1 });
  const num = (c: Column<T>) => (c.numeric ? "text-right tabular-nums" : undefined);

  return (
    <>
      {searchBy ? (
        <div className="px-6 pb-4">
          <Input className="h-10 w-full border-0 bg-muted shadow-none dark:bg-muted focus-visible:border-transparent focus-visible:ring-0 focus-visible:bg-accent dark:focus-visible:bg-accent" type="search" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      ) : null}
      {mobileCard && !loading ? <div className="divide-y divide-border/40 md:hidden">{shown.map((r) => <div key={rowKey(r)}>{mobileCard(r)}</div>)}</div> : null}
      <div className={mobileCard ? "hidden md:block" : undefined}>
      <Table>
        <TableHeader>
          <TableRow className="border-border/50 hover:bg-transparent">
            {columns.map((c) => (
              <TableHead key={c.key} className={cn("px-4 first:pl-6 last:pr-6 h-10 text-xs font-medium uppercase tracking-wide text-muted-foreground", num(c))} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                {c.sort ? (
                  <Button type="button" variant="ghost" size="sm" className={cn("h-8 px-3 text-xs font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground", c.numeric ? "-mr-3" : "-ml-3")} onClick={() => toggle(c.key)}>
                    {c.header}
                    {sort?.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </Button>
                ) : (
                  c.header
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading
            ? [0, 1, 2, 3].map((i) => (
                <TableRow key={i}>
                  {columns.map((c) => (
                    <TableCell key={c.key} className="px-4 py-3 first:pl-6 last:pr-6">
                      <Skeleton className="h-3.5 w-3/4" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : shown.map((r) => (
                <TableRow key={rowKey(r)} className="border-border/40 hover:bg-muted/40">
                  {columns.map((c) => (
                    <TableCell key={c.key} className={cn("px-4 py-4 text-sm first:pl-6 last:pr-6", num(c))}>
                      {c.render(r)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
        </TableBody>
      </Table>
      </div>
      {!loading && shown.length === 0 ? <p className="py-7 text-center text-sm text-muted-foreground">{term ? `No matches for "${q.trim()}".` : empty}</p> : null}
    </>
  );
}
