import React, { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Sparkles, 
  MessageSquare, 
  Target, 
  Smile,
  Briefcase,
  Loader2,
  RefreshCw,
  Brain
} from "lucide-react";
import { useAiSuggestions, AiSuggestion } from "@/hooks/use-ai-suggestions";

interface AiSuggestionsPanelProps {
  vkUserId: number;
  currentMessage?: string;
  onSelectSuggestion: (suggestion: AiSuggestion) => void;
  onAnalysisGenerated?: (analysis: string) => void;
  disabled?: boolean;
}

const getSuggestionIcon = (type: string) => {
  switch (type) {
    case 'business':
      return <Briefcase className="h-4 w-4" />;
    case 'friendly':
      return <Smile className="h-4 w-4" />;
    case 'sales':
      return <Target className="h-4 w-4" />;
    default:
      return <MessageSquare className="h-4 w-4" />;
  }
};

const getSuggestionLabel = (type: string) => {
  switch (type) {
    case 'business':
      return 'Деловой';
    case 'friendly':
      return 'Дружелюбный';
    case 'sales':
      return 'Продажи';
    default:
      return 'Общий';
  }
};

const getSuggestionBadgeColor = (type: string) => {
  switch (type) {
    case 'business':
      return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    case 'friendly':
      return 'bg-green-500/20 text-green-400 border-green-500/30';
    case 'sales':
      return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
    default:
      return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
  }
};

export default function AiSuggestionsPanel({ 
  vkUserId, 
  currentMessage, 
  onSelectSuggestion,
  onAnalysisGenerated,
  disabled = false 
}: AiSuggestionsPanelProps) {
  const {
    generateSuggestions,
    analysis,
    suggestions,
    contactInfo,
    isLoading,
    isSuccess,
    error,
    reset,
    hasError
  } = useAiSuggestions();

  const handleGenerateSuggestions = () => {
    generateSuggestions({
      vkUserId,
      userMessage: currentMessage,
      limit: 5
    });
  };

  // Автоматически вставляем анализ в поле ввода когда он готов
  useEffect(() => {
    if (isSuccess && analysis && onAnalysisGenerated) {
      onAnalysisGenerated(analysis);
    }
  }, [isSuccess, analysis, onAnalysisGenerated]);

  const handleSuggestionClick = (suggestion: AiSuggestion) => {
    onSelectSuggestion(suggestion);
  };

  return (
    <div className="space-y-4">
      {/* Generate Suggestions Button */}
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-blue-300 flex items-center">
          <Sparkles className="h-4 w-4 mr-2" />
          ИИ-предложения
        </h4>
        <div className="flex items-center space-x-2">
          {(isSuccess || hasError) && (
            <Button
              variant="outline"
              size="sm"
              onClick={reset}
              className="text-blue-400 border-blue-500/30 hover:bg-blue-500/10"
              data-testid="button-reset-suggestions"
            >
              <RefreshCw className="h-3 w-3" />
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateSuggestions}
            disabled={disabled || isLoading}
            className="text-blue-400 border-blue-500/30 hover:bg-blue-500/10"
            data-testid="button-generate-suggestions"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3 w-3 mr-2 animate-spin" />
                Генерирую...
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3 mr-2" />
                Получить
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Error State */}
      {hasError && (
        <Card className="bg-red-500/10 border-red-500/30">
          <CardContent className="p-3">
            <div className="text-sm text-red-400">
              ❌ Ошибка генерации предложений: {error?.message}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loading State */}
      {isLoading && (
        <Card className="bg-blue-500/10 border-blue-500/30">
          <CardContent className="p-3">
            <div className="flex items-center space-x-2 text-sm text-blue-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Анализирую диалог и генерирую варианты ответов...</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* AI Analysis Section - показываем анализ AI */}
      {analysis && isSuccess && (
        <Card className="bg-blue-500/5 border-blue-500/20">
          <CardContent className="p-4">
            <div className="flex items-start space-x-2 mb-2">
              <Brain className="h-5 w-5 text-blue-400 flex-shrink-0 mt-1" />
              <div className="flex-1">
                <div className="text-sm font-medium text-blue-300 mb-2">🧠 Анализ ситуации от AI:</div>
                <div className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap">
                  {analysis}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Contact Info */}
      {contactInfo && isSuccess && (
        <Card className="bg-purple-500/5 border-purple-500/20">
          <CardContent className="p-3">
            <div className="text-xs text-purple-400 space-y-1">
              <div className="font-medium">Информация о клиенте:</div>
              <div>Статус: {contactInfo.leadStatus}</div>
              <div>Потенциал: {contactInfo.businessPotential}</div>
              {contactInfo.estimatedOrderValue > 0 && (
                <div>Потенциальная сумма: {contactInfo.estimatedOrderValue.toLocaleString()} ₽</div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Suggestions List */}
      {suggestions.length > 0 && isSuccess && (
        <div className="space-y-2">
          {suggestions.map((suggestion, index) => (
            <Card 
              key={index} 
              className="bg-black/20 border-gray-500/20 hover:border-blue-500/30 cursor-pointer transition-colors"
              onClick={() => handleSuggestionClick(suggestion)}
              data-testid={`suggestion-card-${suggestion.type}-${index}`}
            >
              <CardContent className="p-3">
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="flex items-center space-x-2">
                      <span className="text-lg">{suggestion.emoji}</span>
                      {getSuggestionIcon(suggestion.type)}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-2">
                      <Badge className={getSuggestionBadgeColor(suggestion.type)}>
                        {getSuggestionLabel(suggestion.type)}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-300 leading-relaxed">
                      {suggestion.text}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {isSuccess && suggestions.length === 0 && (
        <Card className="bg-gray-500/10 border-gray-500/30">
          <CardContent className="p-4 text-center">
            <div className="text-sm text-gray-400">
              Предложения не сгенерированы. Попробуйте еще раз.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}