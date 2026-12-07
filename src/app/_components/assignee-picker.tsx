"use client";

import { type ReactNode } from "react";

import { UserAvatar } from "@/app/_components/user-avatar";
import {
  useUpdateIssue,
  type UpdatableIssue,
} from "@/app/_components/use-update-issue";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type PickerMember = {
  userId: string;
  name: string;
  image?: string | null;
};

/**
 * Searchable list of project members with avatars. Each click toggles that
 * person and saves right away.
 */
export function AssigneePicker({
  issue,
  members,
  children,
  label = "Edit assignees",
  align = "start",
  className,
}: {
  issue: UpdatableIssue & { projectId: string };
  members: PickerMember[];
  /** What the trigger shows, usually the current assignees. */
  children: ReactNode;
  label?: string;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const { updateIssue } = useUpdateIssue({ projectId: issue.projectId });
  const selected = issue.assignees.map((assignee) => assignee.userId);
  // Selected people first, then everyone else by name.
  const ordered = [...members].sort(
    (a, b) =>
      Number(selected.includes(b.userId)) -
        Number(selected.includes(a.userId)) || a.name.localeCompare(b.name),
  );

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <button
                  type="button"
                  className={cn(
                    "focus-visible:ring-ring pointer-events-auto -m-1 flex items-center rounded-full p-1 outline-none focus-visible:ring-2",
                    className,
                  )}
                />
              }
            />
          }
        >
          {children}
          <span className="sr-only">{label}</span>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <PopoverContent align={align} className="w-64 p-0">
        <Command
          // Plain "contains" matching on names, like GitHub's picker.
          filter={(value, search) =>
            (value.split("\u0000")[0] ?? "")
              .toLowerCase()
              .includes(search.trim().toLowerCase())
              ? 1
              : 0
          }
        >
          <CommandInput placeholder="Assign to…" />
          <CommandList>
            <CommandEmpty>No people found.</CommandEmpty>
            <CommandGroup>
              {ordered.map((member) => {
                const checked = selected.includes(member.userId);
                return (
                  <CommandItem
                    key={member.userId}
                    value={`${member.name}\u0000${member.userId}`}
                    data-checked={checked}
                    onSelect={() =>
                      updateIssue(issue, {
                        assigneeIds: checked
                          ? selected.filter((id) => id !== member.userId)
                          : [...selected, member.userId],
                      })
                    }
                  >
                    <UserAvatar user={member} />
                    <span className="truncate">{member.name}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
