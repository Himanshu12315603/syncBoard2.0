import { useState } from "react";
import { Lightbulb, Loader2, X, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { aiService } from "@/lib/ai-service";
import { toast } from "sonner";
import type { IssueItem } from "@/lib/api";

interface SmartTaskSuggestionsProps {
  open: boolean;
  onClose: () => void;
  currentTasks: IssueItem[];
  boardTitle: string;
  onAddSuggestion: (title: string) => void;
}

export function SmartTaskSuggestions({
  open,
  onClose,
  currentTasks,
  boardTitle,
  onAddSuggestion,
}: SmartTaskSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const generateSuggestions = async () => {
    if (!aiService.isAvailable()) {
      toast.error("AI feature not available. Please configure OPENAI_API_KEY.");
      return;
    }

    setLoading(true);
    try {
      const tasks = currentTasks.map((t) => ({
        title: t.title,
        description: t.description,
      }));

      const suggested = await aiService.suggestTasks({
        currentTasks: tasks,
        boardContext: boardTitle,
      });

      setSuggestions(suggested);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to generate suggestions";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddSuggestion = (title: string) => {
    onAddSuggestion(title);
    setSuggestions((prev) => prev.filter((s) => s !== title));
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-yellow-500" />
            AI Task Suggestions
          </DialogTitle>
          <DialogDescription>
            Get smart suggestions for tasks you might be missing on this board.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {suggestions.length === 0 && !loading && (
            <div className="text-center py-6">
              <Lightbulb className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
              <p className="text-sm text-muted-foreground">
                Click the button below to let AI analyze your board and suggest missing tasks.
              </p>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
              <p className="text-sm text-muted-foreground">Analyzing your board...</p>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {suggestions.map((suggestion, index) => (
                <div
                  key={index}
                  className="flex items-start gap-2 p-3 rounded-lg border border-border bg-background/50 hover:bg-background transition-colors"
                >
                  <span className="text-xs text-muted-foreground mt-0.5">{index + 1}.</span>
                  <p className="flex-1 text-sm">{suggestion}</p>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 shrink-0"
                    onClick={() => handleAddSuggestion(suggestion)}
                    title="Add this task"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={generateSuggestions}
              disabled={loading}
              className="gap-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lightbulb className="h-4 w-4" />
              )}
              <span>Generate Suggestions</span>
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
