import type { Assessment } from "@/lib/assessment/index.ts";
import { Badge } from "@/app/components/ui";

const LEVEL_TONE = { URGENT: "red", HIGH: "orange", MEDIUM: "amber", LOW: "neutral" } as const;

export function PriorityBadge({ assessment }: { assessment: Assessment }) {
  const { level, score } = assessment.priority;
  return (
    <Badge tone={LEVEL_TONE[level]}>
      {level} · {score}
    </Badge>
  );
}
