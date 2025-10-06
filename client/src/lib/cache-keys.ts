/**
 * Централизованная система управления кэш-ключами
 * Обеспечивает изоляцию чатов и единообразную логику кэширования
 */

export type ChatType = "general" | "private" | "design" | "wholesale";

/**
 * Вычисляет ключ кэша для изоляции чатов
 * 
 * @param chatType - Тип чата
 * @param currentUserId - ID текущего пользователя
 * @param targetUserId - ID целевого пользователя (для private чатов)
 * @returns Ключ для изоляции кэша или undefined для общего кэша
 */
export function getCacheUserKey(
  chatType: ChatType,
  currentUserId?: string,
  targetUserId?: string
): string | undefined {
  if (chatType === "general") return undefined;
  // ИСПРАВЛЕНИЕ: для private/design/wholesale чатов используем currentUserId для изоляции
  return currentUserId;
}

/**
 * Создает namespace для localStorage с учетом пользователя и чата
 * 
 * @param key - Базовый ключ
 * @param userId - ID пользователя
 * @param chatType - Тип чата (опционально)
 * @returns Ключ с namespace
 */
export function getLocalStorageKey(
  key: string,
  userId: string,
  chatType?: ChatType
): string {
  if (chatType) {
    return `${key}:${userId}:${chatType}`;
  }
  return `${key}:${userId}`;
}
