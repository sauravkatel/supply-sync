"use client";

import { Badge } from "@/components/ds/badge";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import type { AuditEntry } from "@repo/api-contract";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { when } from "../../lib/fmt";
import { useLoad } from "../../lib/use-load";

const cols: Column<AuditEntry>[] = [
  { key: "t", header: "When", sort: (a, b) => Date.parse(a.at) - Date.parse(b.at), render: (e) => when(e.at) },
  { key: "u", header: "User", render: (e) => e.user_name },
  { key: "r", header: "Position", render: (e) => <Badge tone="info">{e.role}</Badge> },
  { key: "a", header: "Action", render: (e) => e.action },
];

function Body() {
  const { data, error, reload, loading } = useLoad(api.audit);
  return (
    <>
      <LoadError error={error} retry={() => void reload()} />
      <Card flush title={`${data?.total ?? 0} entries`}>
        <DataTable columns={cols} rows={data?.items ?? []} rowKey={(e) => e.id} loading={loading} empty="No activity yet." searchBy={(e) => `${e.user_name} ${e.action}`} />
      </Card>
    </>
  );
}

export default function Audit() {
  return (
    <Screen href="/audit" title="Audit log" subtitle="Who changed what, newest first.">
      {(user) => user.role === "Warehouse Staff" ? <p className="text-sm text-muted-foreground">Only Admin and Manager can view the audit log.</p> : <Body />}
    </Screen>
  );
}
