"use client";

import { useState } from "react";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { money, when } from "../../lib/fmt";
import type { Customer, CustomerDetail, Purchase } from "../../lib/sales";
import { useLoad } from "../../lib/use-load";

const bought: Column<Purchase>[] = [
  { key: "d", header: "Date", render: (p) => when(p.date) },
  { key: "p", header: "Product", render: (p) => p.product_name },
  { key: "q", header: "Qty", numeric: true, render: (p) => p.quantity },
  { key: "a", header: "Amount", numeric: true, render: (p) => money(p.amount) },
];

function Body() {
  const { data, error, reload, loading } = useLoad(api.customers);
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<CustomerDetail>();
  const view = (c: Customer) => {
    setD(undefined);
    setOpen(true);
    api.customer(c.id).then(setD, () => setOpen(false));
  };
  const cols: Column<Customer>[] = [
    { key: "n", header: "Customer", sort: (a, b) => a.name.localeCompare(b.name), render: (c) => <><strong>{c.name}</strong><div className="text-xs text-muted-foreground">{c.city} · {c.phone}</div></> },
    { key: "o", header: "Orders", numeric: true, sort: (a, b) => a.orders - b.orders, render: (c) => c.orders },
    { key: "u", header: "Units", numeric: true, sort: (a, b) => a.units - b.units, render: (c) => c.units },
    { key: "s", header: "Spent", numeric: true, sort: (a, b) => a.spent - b.spent, render: (c) => money(c.spent) },
    { key: "l", header: "Last purchase", sort: (a, b) => a.last_purchase.localeCompare(b.last_purchase), render: (c) => (c.last_purchase ? when(c.last_purchase) : "") },
    { key: "v", header: "", render: (c) => <Button size="sm" variant="secondary" onClick={() => view(c)}>Details</Button> },
  ];
  return (
    <>
      <LoadError error={error} retry={() => void reload()} />
      <Card flush title={`${data?.total ?? 0} customers`}>
        <DataTable columns={cols} rows={data?.items ?? []} rowKey={(c) => c.id} loading={loading} empty="No customers yet." searchBy={(c) => `${c.name} ${c.city}`} />
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] gap-4 overflow-y-auto rounded-2xl border-0 bg-popover p-7 shadow-2xl sm:max-w-2xl">
          <DialogHeader className="gap-1.5">
            <DialogTitle className="text-lg">{d?.name ?? "Loading…"}</DialogTitle>
            <DialogDescription>{d ? `${d.city} · ${d.orders} orders · ${money(d.spent)} spent` : " "}</DialogDescription>
          </DialogHeader>
          {d ? (
            <>
              <div className="flex flex-wrap gap-2 text-sm">
                {d.top_products.map((p) => (
                  <span key={p.name} className="rounded-full bg-muted px-3 py-1">{p.name} <span className="text-muted-foreground">×{p.units}</span></span>
                ))}
              </div>
              <DataTable columns={bought} rows={d.purchases.slice(0, 15)} rowKey={(p) => p.id} empty="No purchases." />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function Customers() {
  return (
    <Screen href="/customers" title="Customers" subtitle="Who buys what. Sample data.">
      {() => <Body />}
    </Screen>
  );
}
