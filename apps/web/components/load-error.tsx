import { Button } from "@/components/ds/button";
import { Notice } from "@/components/ds/notice";

export function LoadError({ error, retry }: { error?: string; retry: () => void }) {
  if (!error) return null;
  return (
    <Notice bad>
      <div className="flex items-center justify-between gap-3">
        {error}
        <Button size="sm" variant="secondary" onClick={retry}>
          Retry
        </Button>
      </div>
    </Notice>
  );
}
