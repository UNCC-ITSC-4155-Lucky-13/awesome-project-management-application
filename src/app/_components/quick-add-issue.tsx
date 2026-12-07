"use client";

import { useRef, useState } from "react";
import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { api } from "@/trpc/react";

/**
 * "Add issue" at the bottom of a column. Type a title and press Enter to
 * create it in that column; the field stays open for the next one.
 */
export function QuickAddIssue({
  projectId,
  column = "backlog",
  sprintNumber = null,
  assigneeIds,
}: {
  projectId: string;
  column?: string;
  sprintNumber?: string | null;
  assigneeIds?: string[];
}) {
  const utils = api.useUtils();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const create = api.story.create.useMutation({
    onSuccess: async () => {
      setName("");
      await Promise.all([
        utils.story.list.invalidate({ projectId }),
        utils.sprint.listSprints.invalidate({ projectId }),
      ]);
      field.current?.focus();
    },
    onError: (error) =>
      toast.add({
        type: "error",
        title: "Could not create issue",
        description: error.message,
      }),
  });

  const submit = () => {
    const title = name.trim();
    if (!title || create.isPending) return;
    create.mutate({
      projectId,
      name: title,
      column,
      sprintNumber,
      ...(assigneeIds?.length ? { assigneeIds } : {}),
    });
  };

  if (!open) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground w-full justify-start"
        onClick={() => setOpen(true)}
      >
        <PlusIcon aria-hidden />
        Add issue
      </Button>
    );
  }

  return (
    <div className="bg-card rounded-lg border p-2 shadow-xs">
      <Textarea
        ref={field}
        autoFocus
        rows={2}
        value={name}
        disabled={create.isPending}
        placeholder="Issue title"
        aria-label="New issue title"
        maxLength={255}
        className="min-h-0 resize-none border-0 bg-transparent p-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
          if (event.key === "Escape") {
            setName("");
            setOpen(false);
          }
        }}
        onBlur={() => {
          if (!name.trim()) setOpen(false);
        }}
      />
      <div className="flex items-center justify-end gap-1 pt-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setName("");
            setOpen(false);
          }}
        >
          Cancel
        </Button>
        <Button
          size="sm"
          disabled={!name.trim() || create.isPending}
          // Keep the field from blurring and closing before the click lands.
          onMouseDown={(event) => event.preventDefault()}
          onClick={submit}
        >
          Add
        </Button>
      </div>
    </div>
  );
}
