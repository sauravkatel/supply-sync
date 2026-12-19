import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function Notice({ bad = false, children }: { bad?: boolean; children: ReactNode }) {
  return (
    <Alert variant={bad ? "destructive" : "default"} role={bad ? "alert" : "status"}>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
