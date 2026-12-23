// Names a team, new or existing. A sheet on a phone.
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/responsive-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n";

export function TeamNameDialog({ open, onOpenChange, title, description, initialName, onSubmit, loading }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string;
  initialName: string; onSubmit: (name: string) => void; loading?: boolean;
}) {
  const { t } = useT();
  const [name, setName] = useState(initialName);
  const handleSubmit = () => { if (!name.trim()) return; onSubmit(name.trim()); onOpenChange(false); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
        <div className="space-y-2"><Label htmlFor="team-name">{t("teams.nameLabel")}</Label><Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSubmit()} placeholder={t("teams.namePlaceholder")} /></div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={handleSubmit} disabled={!name.trim() || loading}><Check className="mr-1.5 h-4 w-4" /> {loading ? t("teams.saving") : t("teams.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
