/**
 * AI Service Module
 * Provides AI-powered features for SyncBoard
 * Currently supports OpenAI API, can be extended for other providers
 */

interface AIConfig {
  apiKey?: string;
  provider?: "openai" | "anthropic" | "local";
  model?: string;
}

interface GenerateDescriptionParams {
  title: string;
  context?: string;
}

interface SummarizeCommentsParams {
  comments: Array<{ comment: string; author?: string }>;
}

interface SuggestTasksParams {
  currentTasks: Array<{ title: string; description: string }>;
  boardContext?: string;
}

class AIService {
  private config: AIConfig;

  constructor(config: AIConfig = {}) {
    this.config = {
      provider: config.provider || "openai",
      apiKey: config.apiKey || import.meta.env["VITE_OPENAI_API_KEY"],
      model: config.model || "gpt-4o-mini",
    };
  }

  private async callOpenAI(messages: Array<{ role: string; content: string }>): Promise<string> {
    if (!this.config.apiKey) {
      throw new Error(
        "OpenAI API key not configured. Please set VITE_OPENAI_API_KEY environment variable.",
      );
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages,
        temperature: 0.7,
        max_tokens: 500,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "AI request failed");
    }

    const data = await response.json();
    return String(data.choices?.[0]?.message?.content || "");
  }

  /**
   * Generate a task description from a title
   */
  async generateDescription({ title, context }: GenerateDescriptionParams): Promise<string> {
    const systemPrompt = `You are a helpful project management assistant. 
Generate clear, concise task descriptions based on task titles. 
Keep descriptions under 200 words. Focus on what needs to be done and why it matters.`;

    const userPrompt = context
      ? `Task title: "${title}"\nContext: ${context}\n\nGenerate a task description.`
      : `Task title: "${title}"\n\nGenerate a task description.`;

    try {
      const description = await this.callOpenAI([
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ]);
      return description.trim();
    } catch (error) {
      console.error("AI description generation failed:", error);
      throw error;
    }
  }

  /**
   * Summarize comments on a task
   */
  async summarizeComments({ comments }: SummarizeCommentsParams): Promise<string> {
    if (comments.length === 0) {
      return "No comments to summarize.";
    }

    const commentsText = comments
      .map((c, i) => `${i + 1}. ${c.author || "Anonymous"}: ${c.comment}`)
      .join("\n");

    const systemPrompt = `You are a helpful project management assistant.
Summarize comment threads concisely. Highlight key decisions, action items, and concerns.
Keep summaries under 150 words.`;

    const userPrompt = `Summarize these comments:\n\n${commentsText}`;

    try {
      const summary = await this.callOpenAI([
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ]);
      return summary.trim();
    } catch (error) {
      console.error("AI comment summarization failed:", error);
      throw error;
    }
  }

  /**
   * Suggest related tasks based on existing tasks
   */
  async suggestTasks({ currentTasks, boardContext }: SuggestTasksParams): Promise<string[]> {
    if (currentTasks.length === 0) {
      return [];
    }

    const tasksText = currentTasks
      .map((t, i) => `${i + 1}. ${t.title}${t.description ? ` - ${t.description}` : ""}`)
      .join("\n");

    const systemPrompt = `You are a helpful project management assistant.
Suggest 3-5 related tasks that might be missing from the current board.
Consider dependencies, subtasks, and related work.
Return only the task titles, one per line.`;

    const userPrompt = boardContext
      ? `Board context: ${boardContext}\n\nCurrent tasks:\n${tasksText}\n\nSuggest missing related tasks:`
      : `Current tasks:\n${tasksText}\n\nSuggest missing related tasks:`;

    try {
      const suggestions = await this.callOpenAI([
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ]);

      return suggestions
        .split("\n")
        .map((s) => s.replace(/^\d+\.\s*/, "").trim())
        .filter((s) => s.length > 0);
    } catch (error) {
      console.error("AI task suggestion failed:", error);
      throw error;
    }
  }

  /**
   * Improve task description with AI
   */
  async improveDescription(description: string): Promise<string> {
    const systemPrompt = `You are a helpful project management assistant.
Improve task descriptions to be clearer, more actionable, and better structured.
Keep the core meaning but enhance clarity and completeness.`;

    const userPrompt = `Improve this task description:\n\n${description}`;

    try {
      const improved = await this.callOpenAI([
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ]);
      return improved.trim();
    } catch (error) {
      console.error("AI description improvement failed:", error);
      throw error;
    }
  }

  /**
   * Check if AI is configured and available
   */
  isAvailable(): boolean {
    return !!this.config.apiKey;
  }
}

// Export singleton instance
export const aiService = new AIService();

// Export types for use in components
export type { GenerateDescriptionParams, SummarizeCommentsParams, SuggestTasksParams };
