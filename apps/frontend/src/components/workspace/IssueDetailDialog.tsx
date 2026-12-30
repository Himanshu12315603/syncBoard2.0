import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircle, Pencil, Send, Trash2, Check, X, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { aiService } from "@/lib/ai-service";

import { api, type IssueItem, type SectionItem } from "@/lib/api";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AIAssistantButton } from "./AIAssistantButton";

interface IssueDetailDialogProps {
  issue: IssueItem | null;
  sections: SectionItem[];
  currentUserId: string;
  boardId: string;
  onClose: () => void;
  onIssueMoved: (issueId: string, sectionId: string) => void;
  onBoardChanged: () => void;
}

export function IssueDetailDialog({
  issue,
  sections,
  currentUserId,
  boardId,
  onClose,
  onIssueMoved,
  onBoardChanged,
}: IssueDetailDialogProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [newComment, setNewComment] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [commentSummary, setCommentSummary] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);

  useEffect(() => {
    if (issue) {
      setTitle(issue.title);
      setDescription(issue.description || "");
      setSectionId(issue.sectionId);
      setNewComment("");
      setEditingCommentId(null);
      setCommentSummary(null);
    }
  }, [issue]);

  const {
    data: comments = [],
    isLoading: commentsLoading,
    refetch: refetchComments,
  } = useQuery({
    queryKey: ["comments", issue?.id],
    queryFn: () => api.getComments(issue!.id),
    enabled: !!issue,
  });

  if (!issue) return null;

  const invalidateBoard = () => {
    queryClient.invalidateQueries({ queryKey: ["board", boardId] });
  };

  const handleSaveIssue = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await api.updateIssue(issue.id, {
        title: title.trim(),
        description: description.trim(),
      });
      if (sectionId && sectionId !== issue.sectionId) {
        await api.moveIssue(issue.id, sectionId);
        onIssueMoved(issue.id, sectionId);
      } else {
        onBoardChanged();
      }
      invalidateBoard();
      toast.success("Task updated");
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update task";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteIssue = async () => {
    setDeleting(true);
    try {
      await api.deleteIssue(issue.id);
      invalidateBoard();
      onBoardChanged();
      toast.success("Task deleted");
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete task";
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSubmittingComment(true);
    try {
      await api.createComment(issue.id, { comment: newComment.trim() });
      setNewComment("");
      await refetchComments();
      invalidateBoard();
      onBoardChanged();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to add comment";
      toast.error(message);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    if (!editingCommentText.trim()) return;
    try {
      await api.updateComment(commentId, { comment: editingCommentText.trim() });
      setEditingCommentId(null);
      await refetchComments();
      onBoardChanged();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update comment";
      toast.error(message);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await api.deleteComment(commentId);
      await refetchComments();
      invalidateBoard();
      onBoardChanged();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete comment";
      toast.error(message);
    }
  };

  const handleSummarizeComments = async () => {
    if (!aiService.isAvailable()) {
      toast.error("AI feature not available. Please configure OPENAI_API_KEY.");
      return;
    }

    setSummarizing(true);
    try {
      const summary = await aiService.summarizeComments({
        comments: comments.map((c) => ({
          comment: c.comment,
          ...(c.user?.email ? { author: c.user.email } : {}),
        })),
      });
      setCommentSummary(summary);
      toast.success("Comments summarized!");
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to summarize comments";
      toast.error(message);
    } finally {
      setSummarizing(false);
    }
  };

  return (
    <Dialog open={!!issue} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg border-border bg-surface-1 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading text-foreground">Task details</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Edit task info, move across columns, or collaborate in comments.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSaveIssue} className="space-y-3 mt-1">
          <div className="space-y-1">
            <label
              className="text-xs font-semibold text-secondary-foreground"
              htmlFor="edit-issue-title"
            >
              Title
            </label>
            <Input
              id="edit-issue-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                className="text-xs font-semibold text-secondary-foreground"
                htmlFor="edit-issue-desc"
              >
                Description
              </label>
              <AIAssistantButton
                title={title}
                currentDescription={description}
                onDescriptionGenerated={setDescription}
                variant="improve"
                disabled={!title.trim()}
              />
            </div>
            <Textarea
              id="edit-issue-desc"
              rows={3}
              placeholder="Add more context..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-secondary-foreground">Section</label>
            <Select value={sectionId} onValueChange={setSectionId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sections.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleDeleteIssue}
              disabled={deleting}
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              <span>Delete</span>
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" className="add-task-button" disabled={saving}>
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save changes</span>
              </Button>
            </div>
          </div>
        </form>

        <div className="mt-4 pt-4 border-t border-border space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <MessageCircle className="h-3.5 w-3.5 text-primary" />
              <span>Comments ({comments.length})</span>
            </div>
            {comments.length > 2 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleSummarizeComments}
                disabled={summarizing}
                className="gap-1.5 text-xs h-7"
              >
                {summarizing ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>Summarize</span>
              </Button>
            )}
          </div>

          {commentSummary && (
            <div className="rounded-lg bg-primary/10 border border-primary/20 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-primary mb-1">
                <Sparkles className="h-3 w-3" />
                <span>AI Summary</span>
              </div>
              <p className="text-secondary-foreground">{commentSummary}</p>
            </div>
          )}

          <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
            {commentsLoading ? (
              <p className="text-xs text-muted-foreground">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No comments yet. Start the discussion.
              </p>
            ) : (
              comments.map((c) => {
                const isMine = c.userId === currentUserId;
                const authorLabel = c.user?.email || "Team member";
                const initials = authorLabel.slice(0, 2).toUpperCase();
                return (
                  <div
                    key={c.id}
                    className="rounded-lg border border-border bg-background/70 p-2.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="avatar avatar--mj shrink-0">{initials}</span>
                        <span className="font-medium text-foreground truncate">{authorLabel}</span>
                      </div>
                      {isMine && editingCommentId !== c.id && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            className="p-1 text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              setEditingCommentId(c.id);
                              setEditingCommentText(c.comment);
                            }}
                            title="Edit comment"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            className="p-1 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDeleteComment(c.id)}
                            title="Delete comment"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {editingCommentId === c.id ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={editingCommentText}
                          onChange={(e) => setEditingCommentText(e.target.value)}
                          className="h-7 text-xs"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-primary"
                          onClick={() => handleSaveCommentEdit(c.id)}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => setEditingCommentId(null)}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <p className="text-secondary-foreground whitespace-pre-wrap">{c.comment}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <Input
              placeholder="Write a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="h-8 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              className="add-task-button h-8 px-3"
              disabled={submittingComment || !newComment.trim()}
            >
              {submittingComment ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
