import { getErrorMessage } from "@/lib/error-message";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { api, type UserProfile } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function CreateOrgDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (orgId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const org = await api.createOrganization({
        name: name.trim(),
        description: description.trim() || "Team workspace",
      });
      await queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success(`Workspace "${org.name}" created`);
      setName("");
      setDescription("");
      onCreated(org.id);
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create workspace"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-border bg-surface-1">
        <DialogHeader>
          <DialogTitle className="font-heading text-foreground">Create workspace</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Start a new organization to group boards and collaborate with your team.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 mt-1">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-secondary-foreground" htmlFor="org-name">
              Workspace name
            </label>
            <Input
              id="org-name"
              required
              placeholder="e.g. Acme Studio"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-secondary-foreground" htmlFor="org-desc">
              Description
            </label>
            <Textarea
              id="org-desc"
              rows={2}
              placeholder="What is this workspace for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="add-task-button" disabled={loading}>
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Create workspace</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function JoinOrgDialog({
  open,
  onOpenChange,
  onJoined,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJoined: () => void;
}) {
  const queryClient = useQueryClient();
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);

  const { data: invitations = [], refetch } = useQuery({
    queryKey: ["my-invitations"],
    queryFn: api.getMyInvitations,
    enabled: open,
  });

  const handleAccept = async (id: string) => {
    setLoading(true);
    try {
      await api.acceptInvitation(id);
      await queryClient.invalidateQueries({ queryKey: ["organizations"] });
      await refetch();
      toast.success("Joined workspace!");
      setInviteCode("");
      onJoined();
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to accept invitation"));
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (id: string) => {
    try {
      await api.rejectInvitation(id);
      await refetch();
      toast.success("Invitation declined");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to decline"));
    }
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    await handleAccept(inviteCode.trim());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-border bg-surface-1">
        <DialogHeader>
          <DialogTitle className="font-heading text-foreground">Join a workspace</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Accept a pending invitation or paste an invite code.
          </DialogDescription>
        </DialogHeader>

        {invitations.length > 0 && (
          <div className="space-y-2 mt-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Pending for you
            </p>
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {inv.org?.name || "Organization"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    Invited by {inv.inviter?.email}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-primary hover:bg-primary/10"
                    onClick={() => handleAccept(inv.id)}
                    disabled={loading}
                    title="Accept"
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => handleReject(inv.id)}
                    disabled={loading}
                    title="Decline"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="space-y-3 mt-2">
          <div className="space-y-1">
            <label
              className="text-xs font-semibold text-secondary-foreground"
              htmlFor="invite-code"
            >
              Invite code
            </label>
            <Input
              id="invite-code"
              placeholder="Paste invite UUID..."
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="add-task-button"
              disabled={loading || !inviteCode.trim()}
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Join workspace</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProfileDialog({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserProfile;
}) {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(user.description || "");
  const [profile, setProfile] = useState(user.profile || "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateMe({
        description: description.trim(),
        ...(profile.trim() ? { profile: profile.trim() } : {}),
      });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Profile updated");
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update profile"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-border bg-surface-1">
        <DialogHeader>
          <DialogTitle className="font-heading text-foreground">Your profile</DialogTitle>
          <DialogDescription className="text-muted-foreground">{user.email}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 mt-1">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-secondary-foreground" htmlFor="prof-desc">
              Role / Bio
            </label>
            <Textarea
              id="prof-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-secondary-foreground" htmlFor="prof-photo">
              Avatar URL
            </label>
            <Input
              id="prof-photo"
              type="url"
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="add-task-button" disabled={saving}>
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
