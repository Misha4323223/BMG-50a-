import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

// Types for AI suggestions API response
export interface AiSuggestion {
  type: string;
  text: string;
  emoji: string;
}

export interface ContactInfo {
  name: string;
  leadStatus: string;
  businessPotential: string;
  estimatedOrderValue: number;
  notes: string;
  tags: string[];
}

export interface AiSuggestionsResponse {
  success: boolean;
  analysis: string;
  suggestions: AiSuggestion[];
  contactInfo?: ContactInfo;
  vkUserId: number;
}

export interface AiSuggestionsRequest {
  vkUserId: number;
  userMessage?: string;
  limit?: number;
}

export function useAiSuggestions() {

  const {
    mutate: generateSuggestions,
    mutateAsync: generateSuggestionsAsync,
    data: suggestionsData,
    isPending: isLoading,
    isSuccess,
    error,
    reset,
  } = useMutation<AiSuggestionsResponse, Error, AiSuggestionsRequest>({
    mutationFn: async ({ vkUserId, userMessage, limit = 50 }) => {
      const requestBody = {
        vkUserId,
        limit,
        ...(userMessage && { userMessage }),
      };

      const response = await apiRequest("/api/vk/ai-suggestions", {
        method: "POST",
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to generate AI suggestions");
      }

      return response.json();
    },
    onSuccess: (data) => {
      console.log("✅ AI suggestions generated successfully:", data);
    },
    onError: (error) => {
      console.error("❌ Failed to generate AI suggestions:", error);
    },
  });

  return {
    generateSuggestions,
    generateSuggestionsAsync,
    suggestionsData,
    analysis: suggestionsData?.analysis || '',
    suggestions: suggestionsData?.suggestions || [],
    contactInfo: suggestionsData?.contactInfo,
    isLoading,
    isSuccess,
    error,
    reset,
    hasError: !!error,
  };
}