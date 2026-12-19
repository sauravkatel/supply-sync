"use client";

import type { Product, Role, User } from "@repo/api-contract";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { Input } from "@/components/ds/input";
import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { downloadCsv } from "../../lib/csv";
import { money } from "../../lib/fmt";
import { formError } from "../../lib/validate";
import { errMsg, useLoad } from "../../lib/use-load";
import { Notice } from "@/components/ds/notice";

const MGR: Role[] = ["Admin", "Manager"];

function Body({ user }: { user: User }) {
  const { data, error, reload, loading } = useLoad(api.products);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [err, setErr] = useState<string>();
  const [low, setLow] = useState(false);
  const [drafted, setDrafted] = useState<string>();
  const canEdit = MGR.includes(user.role);

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const bad = formError(e.currentTarget);
    if (bad) return setErr(bad);
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "");
    const body = {
      name: s("name"), sku: s("sku"), unit: s("unit"), supplier_name: s("supplier_name"),
      minimum_stock: Number(s("minimum_stock")), target_stock: Number(s("target_stock")), unit_cost: Number(s("unit_cost")),
    };
    setBusy(true);
    try {
      if (editing === "new") await api.createProduct(body);
      else if (editing) await api.updateProduct(editing.id, body);
      setEditing(null);
      setErr(undefined);
      await reload();
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  };

  const rows = (data?.items ?? []).filter((p) => !low || p.current_stock <= p.minimum_stock);
  const draft = async () => {
    try {
      const open = new Set((await api.orders()).items.filter((o) => ["Pending", "Approved", "Ordered"].includes(o.status)).map((o) => o.product_id));
      const need = (data?.items ?? []).filter((p) => p.current_stock <= p.minimum_stock && p.target_stock > p.current_stock && !open.has(p.id));
      await Promise.all(need.map((p) => api.createOrder({ product_id: p.id, quantity: p.target_stock - p.current_stock })));
      setDrafted(need.length ? `Drafted ${need.length} order${need.length > 1 ? "s" : ""} up to target stock. See Orders.` : "Nothing needs reordering.");
    } catch (x) {
      setDrafted(errMsg(x));
    }
  };
  const exportCsv = () => downloadCsv("products.csv", ["name", "sku", "unit", "in_stock", "minimum", "target", "supplier", "unit_cost"], rows.map((p) => [p.name, p.sku, p.unit, p.current_stock, p.minimum_stock, p.target_stock, p.supplier_name, p.unit_cost]));

  const cols: Column<Product>[] = [
    { key: "n", header: "Product", sort: (a, b) => a.name.localeCompare(b.name), render: (p) => <><a href={`/products/${p.id}`} className="font-semibold hover:underline">{p.name}</a><div className="text-xs text-muted-foreground">{p.sku}</div></> },
    { key: "u", header: "Unit", render: (p) => p.unit },
    {
      key: "s", header: "In stock", numeric: true, sort: (a, b) => a.current_stock - b.current_stock,
      render: (p) => <Badge tone={p.current_stock <= p.minimum_stock ? "bad" : "ok"}>{p.current_stock}</Badge>,
    },
    { key: "m", header: "Min", numeric: true, render: (p) => p.minimum_stock },
    { key: "t", header: "Target", numeric: true, render: (p) => p.target_stock },
    { key: "sup", header: "Supplier", render: (p) => p.supplier_name },
    { key: "c", header: "Unit cost", numeric: true, render: (p) => money(p.unit_cost) },
    { key: "e", header: "", render: (p) => (canEdit ? <Button size="sm" variant="secondary" onClick={() => setEditing(p)}>Edit</Button> : null) },
  ];

  const last = useRef(editing);
  if (editing) last.current = editing;
  const shown = editing ?? last.current;
  const e = shown === "new" || shown === null ? undefined : shown;
  return (
    <>
      <LoadError error={error} retry={() => void reload()} />
      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setErr(undefined); } }}>
        <DialogContent className="gap-5 rounded-2xl border-0 bg-popover p-7 shadow-2xl sm:max-w-2xl">
          <DialogHeader className="gap-1.5">
            <DialogTitle className="text-lg">{e ? `Edit ${e.name}` : "New product"}</DialogTitle>
            <DialogDescription>{e ? "Update this product's details. Stock is calculated from movements." : "Add a product to your catalogue. Stock starts at zero and comes from movements."}</DialogDescription>
          </DialogHeader>
          <form noValidate key={e?.id ?? "new"} onSubmit={save} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Name" placeholder="Milk powder" name="name" defaultValue={e?.name} required />
              <Input label="SKU" placeholder="MP-25" name="sku" defaultValue={e?.sku} required />
              <Input label="Unit" placeholder="25kg bag" name="unit" defaultValue={e?.unit} required />
              <Input label="Supplier" placeholder="Dairy Dhankuta" name="supplier_name" defaultValue={e?.supplier_name} required />
              <Input label="Minimum stock" hint="Reorder alert below this" placeholder="0" name="minimum_stock" type="number" min={0} defaultValue={e?.minimum_stock} required />
              <Input label="Target stock" hint="Refill up to this" placeholder="0" name="target_stock" type="number" min={0} defaultValue={e?.target_stock} required />
              <Input label="Unit cost" placeholder="0.00" name="unit_cost" type="number" min={0} step="any" defaultValue={e?.unit_cost} required />
            </div>
            {err ? <Notice bad>{err}</Notice> : null}
            <DialogFooter className="gap-2">
              <Button type="button" variant="secondary" onClick={() => { setEditing(null); setErr(undefined); }}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy ? "Saving..." : e ? "Save changes" : "Add product"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {drafted ? <Notice>{drafted}</Notice> : null}
      <Card flush title={`${data?.total ?? 0} products`} action={
        <div className="flex flex-wrap gap-2">
          {canEdit ? <Button size="sm" variant="secondary" onClick={() => void draft()}>Draft orders</Button> : null}
          <Button size="sm" variant={low ? "primary" : "secondary"} onClick={() => setLow(!low)}>Needs reorder</Button>
          <Button size="sm" variant="secondary" onClick={exportCsv}>Export CSV</Button>
          {canEdit ? <Button size="sm" onClick={() => setEditing("new")}>Add product</Button> : null}
        </div>
      }>
        <DataTable columns={cols} rows={rows} rowKey={(p) => p.id} loading={loading} empty="No products yet." searchBy={(p) => `${p.name} ${p.sku} ${p.supplier_name}`} />
      </Card>
    </>
  );
}

export default function Products() {
  return (
    <Screen href="/products" title="Products" subtitle="Stock is calculated from movements, never edited.">
      {(user) => <Body user={user} />}
    </Screen>
  );
}
