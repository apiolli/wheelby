import { cn } from "cn";

import { NOTIFICATION_TONE_CLASS, notificationKind } from "@/lib/notifications";

// Ícono por tipo sobre un círculo de su tono. Decorativo: el título ya dice qué pasó.
export default function NotificationIcon({
  type,
  className,
}: {
  type: string;
  className?: string;
}) {
  const kind = notificationKind(type);
  const Icon = kind.icon;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full",
        NOTIFICATION_TONE_CLASS[kind.tone],
        className,
      )}
    >
      <Icon className="size-4.5" strokeWidth={1.8} />
    </span>
  );
}
