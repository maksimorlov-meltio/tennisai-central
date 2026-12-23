// ============================================================
// One quiet line on the player's home when the latest session has no
// check-in. No badge, no count, and it goes away by itself after a few days.
// ============================================================
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { QuickSaved } from "@/components/mobile/QuickSaved";
import { QuickSessionCheckIn } from "@/components/mobile/QuickSessionCheckIn";
import { useTrainings } from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";
import { nudgeSession } from "@/lib/sessionCheckIn";
import type { TrainingSession } from "@/types";

export function SessionCheckInNudge({ playerId }: { playerId: string }) {
  const { t, formatDate } = useT();
  const { data } = useTrainings();
  /** The session the sheet was opened for; it outlives the line once saved. */
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [saved, setSaved] = useState<TrainingSession | null>(null);
  const session = data ? nudgeSession(playerId, data, new Date()) : null;

  const close = () => {
    setOpenFor(null);
    setSaved(null);
  };

  return (
    <>
      {session && (
        <button
          type="button"
          onClick={() => setOpenFor(session.id)}
          className="flex min-h-11 w-full items-center justify-between gap-2 border border-border px-3 py-2 text-left text-sm text-muted-foreground touch-manipulation hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 break-words">
            {t("checkIn.nudge", { day: formatDate(session.startDate, { weekday: "long" }), title: session.title })}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      )}
      <Drawer open={openFor !== null} onOpenChange={(next) => !next && close()}>
        <DrawerContent>
          <DrawerHeader className="text-left">
            <DrawerTitle>{saved ? t("quickSaved.title") : t("checkIn.menu.title")}</DrawerTitle>
            <DrawerDescription>{t("checkIn.menu.description")}</DrawerDescription>
          </DrawerHeader>
          {saved ? (
            <QuickSaved result={{ kind: "checkin", playerId, training: saved }} onDone={close} />
          ) : (
            openFor !== null && <QuickSessionCheckIn playerId={playerId} trainingId={openFor} onSaved={setSaved} />
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
