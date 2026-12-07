"use client";

import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { cn } from "@/lib/utils";

type Slots = {
  title: HTMLElement | null;
  actions: HTMLElement | null;
  setTitle: (element: HTMLElement | null) => void;
  setActions: (element: HTMLElement | null) => void;
};

const PageHeaderContext = createContext<Slots | null>(null);

/** Wraps the top bar and the page so pages can put their title in the bar. */
export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  return (
    <PageHeaderContext.Provider
      value={{ title, actions, setTitle, setActions }}
    >
      {children}
    </PageHeaderContext.Provider>
  );
}

/** Where the current page's breadcrumb renders inside the top bar. */
export function PageTitleSlot({ className }: { className?: string }) {
  const context = useContext(PageHeaderContext);
  return (
    <div
      ref={context?.setTitle}
      className={cn("flex min-w-0 flex-1 items-center", className)}
    />
  );
}

/** Where the current page's actions render inside the top bar. */
export function PageActionsSlot({ className }: { className?: string }) {
  const context = useContext(PageHeaderContext);
  return (
    <div
      ref={context?.setActions}
      className={cn("flex shrink-0 items-center gap-2", className)}
    />
  );
}

type Crumb = { label: string; href: string };

/**
 * Sets the page title (with optional parent links and an icon) and page
 * actions in the top bar. Renders nothing in the page itself.
 */
export function PageHeader({
  title,
  icon,
  parents = [],
  actions,
  heading = true,
}: {
  title: string;
  icon?: ReactNode;
  parents?: Crumb[];
  actions?: ReactNode;
  /** Render the title as the page's h1. Turn off when the page has its own. */
  heading?: boolean;
}) {
  const context = useContext(PageHeaderContext);

  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · BetterJira`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  if (!context) return null;
  const Title = heading ? "h1" : "span";

  return (
    <>
      {context.title &&
        createPortal(
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap">
              {parents.map((parent) => (
                <Fragment key={parent.href}>
                  <BreadcrumbItem className="hidden shrink-0 sm:inline-flex">
                    <BreadcrumbLink render={<Link href={parent.href} />}>
                      {parent.label}
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden sm:inline-flex" />
                </Fragment>
              ))}
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="flex min-w-0 items-center gap-2 font-medium">
                  {icon && (
                    <span className="text-muted-foreground flex shrink-0 [&_svg]:size-4">
                      {icon}
                    </span>
                  )}
                  <Title className="truncate text-sm font-medium">
                    {title}
                  </Title>
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>,
          context.title,
        )}
      {context.actions && actions && createPortal(actions, context.actions)}
    </>
  );
}

/** Adds buttons to the top bar's action area from anywhere in the page. */
export function PageActions({
  children,
  last = false,
}: {
  children: ReactNode;
  /** Keep these at the far end, such as an overflow menu. */
  last?: boolean;
}) {
  const context = useContext(PageHeaderContext);
  return context?.actions
    ? createPortal(
        <div className={cn("flex items-center gap-2", last && "order-last")}>
          {children}
        </div>,
        context.actions,
      )
    : null;
}

/** Standard width and spacing for pages that are not boards. */
export function PageContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-4xl space-y-6", className)}>
      {children}
    </div>
  );
}
