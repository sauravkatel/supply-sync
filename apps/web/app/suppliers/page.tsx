"use client";

import { Badge } from "@/components/ds/badge";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { money } from "../../lib/fmt";
import { useLoad } from "../../lib/use-load";

type Row = { name: string; products: number; low: number; value: number };

function Body() {
  const { data, error, reload, loading } = useLoad(api.products);
  const by = new Map<string, Row>();
  for (const p of data?.items ?? []) {
    const r = by.get(p.supplier_name) ?? { name: p.supplier_name, products: 0, low: 0, value: 0 };
    r.products++;
    r.low += p.current_stock <= p.minimum_stock ? 1 : 0;
    r.value += p.current_stock * p.unit_cost;
    by.set(p.supplier_name, r);
  }
  const rows = [...by.values()];
  const cols: Column<Row>[] = [
    { key: "n", header: "Supplier", sort: (a, b) => a.name.localeCompare(b.name), render: (r) => <strong>{r.name}</strong> },
    { key: "p", header: "Products", numeric: true, sort: (a, b) => a.products - b.products, render: (r) => r.products },
    { key: "l", header: "Low stock", numeric: true, sort: (a, b) => a.low - b.low, render: (r) => <Badge tone={r.low ? "bad" : "ok"}>{r.low}</Badge> },
    { key: "v", header: "Stock value", numeric: true, sort: (a, b) => a.value - b.value, render: (r) => money(r.value) },
  ];
  return (
    <>
      <LoadError error={error} retry={() => void reload()} />
      <Card flush title={`${rows.length} suppliers`}>
        <DataTable columns={cols} rows={rows} rowKey={(r) => r.name} loading={loading} empty="No suppliers yet." searchBy={(r) => r.name} />
      </Card>
    </>
  );
}

export default function Suppliers() {
  return (
    <Screen href="/suppliers" title="Suppliers" subtitle="Grouped from your products.">
      {() => <Body />}
    </Screen>
  );
}
