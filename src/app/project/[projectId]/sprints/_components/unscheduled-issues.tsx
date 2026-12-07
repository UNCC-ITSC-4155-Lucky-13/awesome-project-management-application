"use client";

import { useState } from "react";
import { ChevronRightIcon, InboxIcon } from "lucide-react";

import { BoardColumn } from "@/app/_components/board-column";
import { IssueCard } from "@/app/_components/issue-card";
import { IssueDropZone } from "@/app/_components/issue-drop-zone";
import { QuickAddIssue } from "@/app/_components/quick-add-issue";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { type RouterOutputs } from "@/trpc/react";
import { BacklogFilterButton, type BacklogFilter } from "./backlog-filter";

type Story = RouterOutputs["story"]["list"][number];
type Member = RouterOutputs["member"]["list"][number];

const TITLE = "Issues without sprint";

/**
 * Issues with no sprint. Wide screens show a column beside the sprints; narrow
 * screens pin a collapsible, sideways-scrolling bar to the top, so the endless
 * sprint list below doesn't push it out of reach.
 */
export function UnscheduledIssues({
  layout,
  projectId,
  issues,
  members,
  filter,
  onFilterChange,
  pendingIssueId,
  onDropIssue,
}: {
  layout: "column" | "bar";
  projectId: string;
  issues: Story[];
  members: Member[];
  filter: BacklogFilter;
  onFilterChange: (filter: BacklogFilter) => void;
  pendingIssueId: string | undefined;
  onDropIssue: (issueId: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const filterButton = (
    <BacklogFilterButton
      filter={filter}
      onChange={onFilterChange}
      members={members}
    />
  );
  const cards = issues.map((issue) => (
    <IssueCard
      key={issue.id}
      issue={issue}
      members={members}
      draggable
      showSprint={false}
      pending={pendingIssueId === issue.id}
    />
  ));
  const icon = (
    <InboxIcon aria-hidden className="text-muted-foreground size-4" />
  );

  if (layout === "column") {
    return (
      <div className="sticky top-16 max-h-[calc(100vh-5rem)] shrink-0 overflow-y-auto rounded-xl">
        <BoardColumn
          title={TITLE}
          icon={icon}
          count={issues.length}
          action={filterButton}
          onDropIssue={onDropIssue}
          footer={<QuickAddIssue projectId={projectId} />}
        >
          {cards}
        </BoardColumn>
      </div>
    );
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      // Lets jumps scroll a sprint clear of this bar.
      data-pinned-unscheduled=""
      className="bg-background sticky top-12 z-10 -mx-4 -mt-4 mb-4 self-stretch border-b md:-mx-6 md:-mt-6 md:mb-6"
    >
      <IssueDropZone
        aria-label={TITLE}
        onDropIssue={onDropIssue}
        className="rounded-none"
      >
        <div className="flex h-12 items-center gap-2 px-2 md:px-4">
          <CollapsibleTrigger
            render={<Button variant="ghost" size="sm" className="min-w-0" />}
          >
            <ChevronRightIcon
              aria-hidden
              className="text-muted-foreground transition-transform in-data-panel-open:rotate-90"
            />
            {icon}
            <span className="truncate">{TITLE}</span>
            <span className="text-muted-foreground tabular-nums">
              {issues.length}
            </span>
          </CollapsibleTrigger>
          <div className="ml-auto">{filterButton}</div>
        </div>
        <CollapsibleContent>
          <div className="overflow-x-auto pb-3">
            <div className="flex w-max items-start gap-3 px-4 md:px-6">
              {cards.map((card) => (
                <div key={card.key} className="w-64 shrink-0">
                  {card}
                </div>
              ))}
              <div className="w-64 shrink-0">
                <QuickAddIssue projectId={projectId} />
              </div>
            </div>
          </div>
        </CollapsibleContent>
      </IssueDropZone>
    </Collapsible>
  );
}
