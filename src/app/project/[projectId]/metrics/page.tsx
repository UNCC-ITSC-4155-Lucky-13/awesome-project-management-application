import { ChartColumnIcon } from "lucide-react";

import { PageContainer, PageHeader } from "@/app/_components/page-header";

export default function Page() {
  return (
    <PageContainer>
      <PageHeader title="Metrics" icon={<ChartColumnIcon />} />
    </PageContainer>
  );
}
