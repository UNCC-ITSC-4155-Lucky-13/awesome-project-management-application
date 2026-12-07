import { AppSidebar } from "@/app/_components/app-sidebar";
import { NotificationMenu } from "@/app/_components/notification-menu";
import {
  PageActionsSlot,
  PageHeaderProvider,
  PageTitleSlot,
} from "@/app/_components/page-header";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

/** The sidebar and top bar around every signed-in page. */
export function AppShell({
  projectId,
  children,
}: {
  /** The project the sidebar shows. */
  projectId: string;
  children: React.ReactNode;
}) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar projectId={projectId} />
        <SidebarInset className="min-w-0">
          <PageHeaderProvider>
            <header className="bg-background sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b px-4">
              <SidebarTrigger className="-ml-1" />
              <Separator
                orientation="vertical"
                className="mr-1 h-4 data-vertical:self-center"
              />
              <PageTitleSlot />
              <PageActionsSlot />
              <NotificationMenu />
            </header>
            <div className="min-w-0 flex-1 p-4 md:p-6">{children}</div>
          </PageHeaderProvider>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
