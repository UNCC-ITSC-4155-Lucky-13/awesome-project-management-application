"use client";

import { type ReactNode } from "react";
import { ChevronDownIcon, PencilIcon, UserXIcon } from "lucide-react";

import { AvatarStack, UserAvatar } from "@/app/_components/user-avatar";
import {
  useUpdateIssue,
  type UpdatableIssue,
} from "@/app/_components/use-update-issue";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";

export type PickerMember = {
  userId: string;
  name: string;
  image?: string | null;
};

/**
 * Searchable list of people with avatars, like GitHub's assignee picker.
 * Selected people are listed first. Each click toggles one person.
 */
export function MemberCommand({
  members,
  selected,
  onToggle,
  placeholder = "Assign to…",
  before,
}: {
  members: PickerMember[];
  selected: string[];
  onToggle: (userId: string) => void;
  placeholder?: string;
  /** Extra items listed above the people, such as "No assignee". */
  before?: ReactNode;
}) {
  const ordered = [...members].sort(
    (a, b) =>
      Number(selected.includes(b.userId)) -
        Number(selected.includes(a.userId)) || a.name.localeCompare(b.name),
  );
  return (
    <Command
      // Plain "contains" matching on names. Item values are "name\0id".
      filter={(value, search) =>
        (value.split("\u0000")[0] ?? "")
          .toLowerCase()
          .includes(search.trim().toLowerCase())
          ? 1
          : 0
      }
    >
      <CommandInput placeholder={placeholder} />
      <CommandList>
        <CommandEmpty>No people found.</CommandEmpty>
        <CommandGroup>
          {before}
          {ordered.map((member) => (
            <CommandItem
              key={member.userId}
              value={`${member.name}\u0000${member.userId}`}
              data-checked={selected.includes(member.userId)}
              onSelect={() => onToggle(member.userId)}
            >
              <UserAvatar user={member} />
              <span className="truncate">{member.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];

/**
 * The assignees on a card or issue page. Hovering shows a pencil; clicking
 * opens the picker, and each change saves right away.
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

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              "group/assignees focus-visible:ring-ring hover:bg-muted aria-expanded:bg-muted pointer-events-auto -m-1 flex items-center gap-1.5 rounded-full p-1 pr-2 outline-none focus-visible:ring-2",
              className,
            )}
          />
        }
      >
        {children}
        <span className="sr-only">{label}</span>
        <PencilIcon
          aria-hidden
          className="text-muted-foreground ml-auto size-3 shrink-0 opacity-0 transition-opacity group-hover/assignees:opacity-100 group-focus-visible/assignees:opacity-100 group-aria-expanded/assignees:opacity-100"
        />
      </PopoverTrigger>
      <PopoverContent align={align} className="w-64 p-0">
        <MemberCommand
          members={members}
          selected={selected}
          onToggle={(userId) =>
            updateIssue(issue, { assigneeIds: toggle(selected, userId) })
          }
        />
      </PopoverContent>
    </Popover>
  );
}

/** An assignee field for forms: shows who is picked and opens the picker. */
export function AssigneeSelect({
  id,
  members,
  value,
  onChange,
  disabled,
  invalid,
  placeholder = "No assignees",
  unassignedOption,
}: {
  id?: string;
  members: PickerMember[];
  value: string[];
  onChange: (userIds: string[]) => void;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
  /** Adds a "No assignee" choice that puts this value in the list. */
  unassignedOption?: string;
}) {
  const picked = members.filter((member) => value.includes(member.userId));
  const unassignedPicked =
    unassignedOption !== undefined && value.includes(unassignedOption);
  const names = [
    ...(unassignedPicked ? ["No assignee"] : []),
    ...picked.map((member) => member.name),
  ];
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-invalid={invalid ? true : undefined}
            className="w-full justify-between font-normal"
          />
        }
      >
        {names.length > 0 ? (
          <span className="flex min-w-0 items-center gap-2">
            {picked.length > 0 && <AvatarStack users={picked} />}
            <span className="truncate">{names.join(", ")}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
        <ChevronDownIcon aria-hidden className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) p-0">
        <MemberCommand
          members={members}
          selected={value}
          onToggle={(userId) => onChange(toggle(value, userId))}
          before={
            unassignedOption !== undefined && (
              <CommandItem
                value={`No assignee\u0000${unassignedOption}`}
                data-checked={unassignedPicked}
                onSelect={() => onChange(toggle(value, unassignedOption))}
              >
                <UserXIcon aria-hidden />
                No assignee
              </CommandItem>
            )
          }
        />
      </PopoverContent>
    </Popover>
  );
}
