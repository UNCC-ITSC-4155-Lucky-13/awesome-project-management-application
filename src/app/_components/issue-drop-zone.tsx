"use client";

import { useState, type ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Identifies issue drags so drop zones ignore dragged text, links and files. */
const ISSUE_DRAG_TYPE = "application/x-issue-id";

/** Starts a native drag that carries an issue id. `IssueCard` calls this. */
export function setIssueDragData(dataTransfer: DataTransfer, issueId: string) {
  dataTransfer.effectAllowed = "move";
  dataTransfer.setData(ISSUE_DRAG_TYPE, issueId);
  dataTransfer.setData("text/plain", issueId);
}

const isIssueDrag = (dataTransfer: DataTransfer) =>
  dataTransfer.types.includes(ISSUE_DRAG_TYPE);

type IssueDropZoneProps = Omit<
  ComponentProps<"div">,
  "onDragEnter" | "onDragOver" | "onDragLeave" | "onDrop"
> & {
  /** Called with the dropped issue's id. */
  onDropIssue: (issueId: string) => void;
};

/**
 * A region that accepts dragged issue cards and highlights while one is over
 * it. Use one per board column, sprint × status cell, or backlog list.
 */
export function IssueDropZone({
  onDropIssue,
  className,
  ...props
}: IssueDropZoneProps) {
  const [over, setOver] = useState(false);

  return (
    <div
      {...props}
      data-drop-target={over || undefined}
      className={cn(
        "data-drop-target:bg-primary/5 data-drop-target:ring-primary/50 rounded-lg transition-colors data-drop-target:ring-2",
        className,
      )}
      onDragOver={(event) => {
        if (!isIssueDrag(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(event) => {
        // Moving between this zone's own children is not leaving it.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOver(false);
        }
      }}
      onDrop={(event) => {
        if (!isIssueDrag(event.dataTransfer)) return;
        event.preventDefault();
        setOver(false);
        onDropIssue(event.dataTransfer.getData(ISSUE_DRAG_TYPE));
      }}
    />
  );
}
