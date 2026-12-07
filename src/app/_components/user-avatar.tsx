import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

type AvatarUser = { name: string | null; image?: string | null };

export const getInitials = (name: string | null | undefined) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

export function UserAvatar({
  user,
  size = "sm",
  className,
}: {
  user: AvatarUser;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  return (
    <Avatar size={size} className={className} aria-hidden>
      {user.image && <AvatarImage src={user.image} alt="" />}
      <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
    </Avatar>
  );
}

/** Overlapping avatars that show at most `max` people, then "+N". */
export function AvatarStack({
  users,
  max = 3,
  className,
}: {
  users: AvatarUser[];
  max?: number;
  className?: string;
}) {
  const visible = users.length > max ? users.slice(0, max - 1) : users;
  const hidden = users.length - visible.length;
  return (
    <AvatarGroup
      className={cn("*:data-[slot=avatar]:ring-card -space-x-1.5", className)}
    >
      {visible.map((user, index) => (
        <UserAvatar key={`${user.name}-${index}`} user={user} />
      ))}
      {hidden > 0 && (
        <AvatarGroupCount className="ring-card text-[0.65rem] font-medium">
          +{hidden}
        </AvatarGroupCount>
      )}
    </AvatarGroup>
  );
}
