import { Typography } from "@/app/_components/typography";

import type { ProjectFormValues } from "@/lib/project-form";
import { parseLocalDate } from "@/lib/local-date";

function formatDate(value: string) {
  return parseLocalDate(value).toLocaleDateString(undefined, {
    dateStyle: "long",
  });
}

export function ReviewStep({ values }: { values: ProjectFormValues }) {
  const description = values.description.trim();
  const duration = Number(values.sprintDurationWeeks);

  return (
    <div className="space-y-4">
      <ReviewRow label="Name">{values.name.trim()}</ReviewRow>
      <ReviewRow label="Description">
        {description === "" ? "None" : description}
      </ReviewRow>
      <ReviewRow label="Sprints">
        {values.sprintsEnabled
          ? `Starting ${formatDate(values.sprintStartDate)}, every ${duration} ${duration === 1 ? "week" : "weeks"}`
          : "Disabled"}
      </ReviewRow>
    </div>
  );
}

function ReviewRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Typography variant="caption">{label}</Typography>
      <Typography className="break-words whitespace-pre-wrap">
        {children}
      </Typography>
    </div>
  );
}
