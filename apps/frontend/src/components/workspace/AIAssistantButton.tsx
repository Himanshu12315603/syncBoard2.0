import { useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { aiService } from "@/lib/ai-service";
import { toast } from "sonner";

interface AIAssistantButtonProps {
  title: string;
  onDescriptionGenerated: (description: string) => void;
  disabled?: boolean;
  variant?: "generate" | "improve";
  currentDescription?: string;
}

export function AIAssistantButton({
  title,
  onDescriptionGenerated,
  disabled = false,
  variant = "generate",
  currentDescription = "",
}: AIAssistantButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    if (!aiService.isAvailable()) {
      toast.error("AI feature not available. Please configure OPENAI_API_KEY.");
      return;
    }

    setLoading(true);
    try {
      let description: string;

      if (variant === "improve" && currentDescription) {
        description = await aiService.improveDescription(currentDescription);
        toast.success("Description improved!");
      } else {
        description = await aiService.generateDescription({ title });
        toast.success("Description generated!");
      }

      onDescriptionGenerated(description);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to generate description";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleGenerate}
      disabled={disabled || loading || !title.trim()}
      className="gap-1.5 text-xs"
    >
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
      <span>{variant === "improve" ? "Improve with AI" : "Generate with AI"}</span>
    </Button>
  );
}
