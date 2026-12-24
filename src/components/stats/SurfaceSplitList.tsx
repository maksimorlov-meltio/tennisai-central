// Results per surface.
import { SplitResult } from "@/components/stats/SplitResult";
import { surfaceLabel } from "@/lib/stats/format";
import type { SurfaceSplitStats } from "@/types";

export function SurfaceSplitList({ splits, minResults }: { splits: SurfaceSplitStats[]; minResults: number }) {
  return (
    <div>
      {splits.map((split) => (
        <div key={split.surface} className="space-y-1.5 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0">
          <SplitResult label={surfaceLabel(split.surface)} split={split} minResults={minResults} />
        </div>
      ))}
    </div>
  );
}
