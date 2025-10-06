import { GoogleGenAI } from "@google/genai";

interface CompanyInfo {
  name: string;
  description?: string;
  email?: string;
  phone?: string;
  vkLink?: string;
  website?: string;
  address?: string;
}

export class GeminiWebSearchService {
  private genAI: GoogleGenAI;

  constructor(apiKey: string) {
    this.genAI = new GoogleGenAI({ apiKey });
  }

  async searchCompanyInfo(companyName: string, website?: string): Promise<CompanyInfo> {
    try {
      console.log(`🔍 Ищем информацию о компании: ${companyName}${website ? ` (${website})` : ''}`);

      const searchQuery = website 
        ? `Найди контактную информацию компании ${companyName} сайт ${website}: email, телефон, адрес, описание, ВКонтакте`
        : `Найди контактную информацию компании ${companyName}: сайт, email, телефон, адрес, описание, ВКонтакте`;

      const groundingTool = {
        googleSearch: {}
      };

      const response = await this.genAI.models.generateContent({
        model: "gemini-2.0-flash-exp",
        contents: [{
          role: "user",
          parts: [{
            text: `${searchQuery}

Верни информацию в формате JSON (только JSON, без дополнительного текста):
{
  "name": "название компании",
  "description": "краткое описание деятельности",
  "email": "контактный email",
  "phone": "телефон",
  "vkLink": "ссылка на страницу ВКонтакте",
  "website": "официальный сайт",
  "address": "адрес"
}

Если какой-то информации нет, используй null. Обязательно постарайся найти хотя бы email или телефон.`
          }]
        }],
        config: {
          tools: [groundingTool],
          temperature: 0.1,
          maxOutputTokens: 2048
        }
      });

      const responseText = response.text || '';
      console.log('📄 Ответ Gemini:', responseText.substring(0, 200));

      // Извлекаем JSON блок (может быть объектом {...} или массивом [{...}])
      let jsonMatch = responseText.match(/```json\s*([\s\S]*?)\s*```/);
      if (!jsonMatch) {
        // Пробуем найти JSON без маркеров кода
        jsonMatch = responseText.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
      }
      
      if (!jsonMatch) {
        throw new Error('Не удалось распарсить JSON из ответа Gemini');
      }

      const jsonText = jsonMatch[1] || jsonMatch[0];
      let parsedData = JSON.parse(jsonText);
      
      // Если получили массив, берем первый элемент
      if (Array.isArray(parsedData)) {
        if (parsedData.length === 0) {
          throw new Error('Gemini вернул пустой массив');
        }
        parsedData = parsedData[0];
      }

      const companyInfo: CompanyInfo = parsedData;

      console.log('✅ Информация о компании получена:', {
        name: companyInfo.name,
        hasEmail: !!companyInfo.email,
        hasPhone: !!companyInfo.phone,
        hasVk: !!companyInfo.vkLink
      });

      return companyInfo;

    } catch (error) {
      console.error('❌ Ошибка поиска информации через Gemini:', error);
      throw new Error(`Не удалось найти информацию о компании: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
