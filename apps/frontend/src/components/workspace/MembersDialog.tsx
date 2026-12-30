import { getErrorMessage } from "@/lib/error-message";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Shield, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface MembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  orgName: string;
  isAdmin: boolean;
  currentUserId: string;
}

export function MembersDialog({
  open,
  onOpenChange,
  orgId,
  orgName,
  isAdmin,
  currentUserId,
}: MembersDialogProps) {
  const queryClient = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [lastInviteCode, setLastInviteCode] = useState<string | null>(null);

  const { data: membersData, isLoading } = useQuery({
    queryKey: ["members", orgId],
    queryFn: () => api.getMembers(orgId),
    enabled: open && !!orgId,
  });

  const { data: pendingInvites = [] } = useQuery({
    queryKey: ["org-invitations", orgId],
    queryFn: () => api.getOrgInvitations(orgId),
    enabled: open && !!orgId && isAdmin,
  });

  const members = membersData?.membership ?? [];

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const res = await api.inviteMember({ email: inviteEmail.trim(), orgId });
      setLastInviteCode(res.inviteId);
      setInviteEmail("");
      queryClient.invalidateQueries({ queryKey: ["org-invitations", orgId] });
      toast.success(`Invitation created for ${res.email}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to send invite"));
    } finally {
      setInviting(false);
    }
  };

  const handleRemove = async (userId: string) => {
    try {
      await api.removeMember(userId, orgId);
      queryClient.invalidateQueries({ queryKey: ["members", orgId] });
      toast.success("Member removed");
    } catch (err) {
      toast.error(getErrorMessage(err, "Cannot remove member"));
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast.success("Invite code copied to clipboard");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-border bg-surface-1 max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading text-foreground">{orgName} — Members</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Manage workspace members and invitations.
          </DialogDescription>
        </DialogHeader>

        {isAdmin && (
          <form onSubmit={handleInvite} className="space-y-2 pt-2">
            <label
              className="text-xs font-semibold text-secondary-foreground"
              htmlFor="invite-email"
            >
              Invite a teammate by email
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="invite-email"
                type="email"
                required
                placeholder="teammate@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="h-9 text-xs"
              />
              <Button type="submit" size="sm" className="add-task-button h-9" disabled={inviting}>
                {inviting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>Invite</span>
              </Button>
            </div>
            {lastInviteCode && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs">
                <span className="truncate text-foreground">
                  Invite code: <code className="font-mono font-semibold">{lastInviteCode}</code>
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6 shrink-0"
                  onClick={() => copyCode(lastInviteCode)}
                >
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            )}
          </form>
        )}

        <div className="space-y-2 pt-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Members ({members.length})
          </p>
          {isLoading ? (
            <p className="text-xs text-muted-foreground">Loading members...</p>
          ) : (
            <div className="space-y-2">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="avatar avatar--ak shrink-0">
                      {m.user.email.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">
                        {m.user.email}
                        {m.userId === currentUserId && " (You)"}
                      </p>
                      <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                        {m.role === "admin" && <Shield className="h-2.5 w-2.5 text-primary" />}
                        {m.role}
                      </p>
                    </div>
                  </div>
                  {isAdmin && m.userId !== currentUserId && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => handleRemove(m.userId)}
                      title="Remove member"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {isAdmin && pendingInvites.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Pending Invitations ({pendingInvites.length})
            </p>
            <div className="space-y-1.5">
              {pendingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-background/50 px-3 py-1.5 text-xs"
                >
                  <span className="truncate text-secondary-foreground">{inv.email}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => copyCode(inv.id)}
                  >
                    <Copy className="h-3 w-3 mr-1" /> Copy code
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
