"use client";

import { useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDaysIcon,
  ChartColumnIcon,
  EllipsisIcon,
  PencilIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";

import { IconPicker } from "@/app/_components/icon-picker";
import { ViewIcon } from "@/app/_components/view-icon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { toast } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { type ViewIconKey } from "@/lib/view-icons";
import { api, type RouterOutputs } from "@/trpc/react";
import { NavUser } from "@/app/_components/nav-user";
import { ProjectSwitcher } from "@/app/_components/project-switcher";
import { LAST_PROJECT_COOKIE } from "@/lib/project-navigation";

type View = RouterOutputs["view"]["list"][number];
type Scope = "personal" | "workspace";

function NavLink({
  href,
  title,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string;
  title: string;
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        render={<Link href={href} />}
        isActive={active}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
      >
        <Icon aria-hidden />
        <span>{title}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function ViewLink({
  view,
  href,
  active,
  editable,
  onNavigate,
}: {
  view: View;
  href: string;
  active: boolean;
  editable: boolean;
  onNavigate: () => void;
}) {
  const router = useRouter();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        render={<Link href={href} />}
        isActive={active}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
      >
        <ViewIcon icon={view.icon} />
        <span>{view.name}</span>
      </SidebarMenuButton>
      {editable && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuAction
                showOnHover
                aria-label={`${view.name} options`}
                className="hover:bg-sidebar-foreground/10 top-1 right-1 size-6"
              />
            }
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" className="w-40">
            <DropdownMenuItem onClick={() => router.push(`${href}?edit=1`)}>
              <PencilIcon />
              Edit view
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => router.push(`${href}?delete=1`)}
            >
              <Trash2Icon />
              Delete view
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </SidebarMenuItem>
  );
}

function AddViewButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <SidebarGroupAction
            aria-label={label}
            onClick={onClick}
            className="top-3 right-2 size-6"
          />
        }
      >
        <PlusIcon />
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

export function AppSidebar({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const router = useRouter();

  // Pages outside a project, like Preferences, show the last project's sidebar.
  useEffect(() => {
    document.cookie = `${LAST_PROJECT_COOKIE}=${encodeURIComponent(projectId)}; path=/; max-age=31536000; samesite=lax`;
  }, [projectId]);
  const projectPath = `/project/${encodeURIComponent(projectId)}`;
  const { setOpenMobile } = useSidebar();
  const closeMobile = () => setOpenMobile(false);
  const utils = api.useUtils();

  const { data: me } = api.user.me.useQuery();
  const { data: members = [] } = api.member.list.useQuery({ projectId });
  const { data: views = [] } = api.view.list.useQuery({ projectId });
  const myRole = members.find((member) => member.userId === me?.id)?.role;
  const isManager = myRole === "owner" || myRole === "admin";
  const workspaceViews = views.filter((view) => view.ownerUserId === null);
  const myViews = views.filter((view) => view.ownerUserId === me?.id);

  const [createScope, setCreateScope] = useState<Scope | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<ViewIconKey>("layout-dashboard");
  const [nameError, setNameError] = useState<string>();

  const create = api.view.create.useMutation({
    onSuccess: async (view) => {
      await utils.view.list.invalidate({ projectId });
      setCreateScope(null);
      router.push(`${projectPath}/views/${view.id}`);
    },
    onError: (error) =>
      toast.add({
        type: "error",
        title: "Could not create view",
        description: error.message,
      }),
  });

  const openCreate = (scope: Scope) => {
    setName("");
    setIcon(scope === "personal" ? "user" : "layout-dashboard");
    setNameError(undefined);
    setCreateScope(scope);
  };

  const submitCreate = () => {
    if (!createScope) return;
    if (!name.trim()) {
      setNameError("Enter a view name.");
      return;
    }
    create.mutate({
      projectId,
      name: name.trim(),
      icon,
      configuration: {
        columns: ["backlog", "todo", "in_progress", "done"],
        groupBy: "status",
        rowSplit: null,
        filters: {},
        sort: null,
      },
      scope: createScope,
    });
  };

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <Sidebar>
        <SidebarHeader>
          <ProjectSwitcher projectId={projectId} />
        </SidebarHeader>

        <SidebarContent>
          <nav aria-label="Main navigation">
            <SidebarGroup>
              <SidebarGroupLabel>Workspace views</SidebarGroupLabel>
              {isManager && (
                <AddViewButton
                  label="New workspace view"
                  onClick={() => openCreate("workspace")}
                />
              )}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {workspaceViews.map((view) => {
                    const href = `${projectPath}/views/${view.id}`;
                    return (
                      <ViewLink
                        key={view.id}
                        view={view}
                        href={href}
                        active={isActive(href)}
                        editable={isManager}
                        onNavigate={closeMobile}
                      />
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>My views</SidebarGroupLabel>
              <AddViewButton
                label="New personal view"
                onClick={() => openCreate("personal")}
              />
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {myViews.map((view) => {
                    const href = `${projectPath}/views/${view.id}`;
                    return (
                      <ViewLink
                        key={view.id}
                        view={view}
                        href={href}
                        active={isActive(href)}
                        editable
                        onNavigate={closeMobile}
                      />
                    );
                  })}
                  {myViews.length === 0 && (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        className="text-muted-foreground"
                        onClick={() => openCreate("personal")}
                      >
                        <PlusIcon aria-hidden />
                        <span>New personal view</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>Planning</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  <NavLink
                    href={`${projectPath}/sprints`}
                    title="Sprints"
                    icon={CalendarDaysIcon}
                    active={isActive(`${projectPath}/sprints`)}
                    onNavigate={closeMobile}
                  />
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>Project</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  <NavLink
                    href={`${projectPath}/settings/members`}
                    title="Members"
                    icon={UsersIcon}
                    active={isActive(`${projectPath}/settings/members`)}
                    onNavigate={closeMobile}
                  />
                  {/* Metrics are only for project admins and owners. */}
                  {isManager && (
                    <NavLink
                      href={`${projectPath}/metrics`}
                      title="Metrics"
                      icon={ChartColumnIcon}
                      active={isActive(`${projectPath}/metrics`)}
                      onNavigate={closeMobile}
                    />
                  )}
                  <NavLink
                    href={`${projectPath}/settings/project`}
                    title="Settings"
                    icon={SettingsIcon}
                    active={isActive(`${projectPath}/settings/project`)}
                    onNavigate={closeMobile}
                  />
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </nav>
        </SidebarContent>

        <SidebarFooter>
          <NavUser />
        </SidebarFooter>
      </Sidebar>

      <Dialog
        open={createScope !== null}
        onOpenChange={(open) => {
          if (!open) setCreateScope(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {createScope === "workspace"
                ? "New workspace view"
                : "New personal view"}
            </DialogTitle>
            <DialogDescription>
              {createScope === "workspace"
                ? "Everyone in the project will see this view."
                : "Only you will see this view."}
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              submitCreate();
            }}
          >
            <Field data-invalid={nameError ? true : undefined}>
              <FieldLabel htmlFor="new-view-name">Name</FieldLabel>
              <div className="flex gap-2">
                <IconPicker value={icon} onChange={setIcon} />
                <Input
                  id="new-view-name"
                  autoFocus
                  value={name}
                  aria-invalid={nameError ? true : undefined}
                  onChange={(event) => {
                    setName(event.target.value);
                    setNameError(undefined);
                  }}
                />
              </div>
              <FieldError>{nameError}</FieldError>
            </Field>
            <DialogFooter className="mt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateScope(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={create.isPending}>
                Create view
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
