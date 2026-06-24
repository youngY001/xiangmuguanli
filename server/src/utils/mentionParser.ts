/**
 * 从文本中提取所有被提及的 userId
 * 匹配格式: @[username](userId)
 */
export function extractMentions(text: string): string[] {
  if (!text) {return [];}

  const mentions: string[] = [];
  const regex = /@\[.*?\]\(([\w-]+)\)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    mentions.push(match[1]);
  }

  // 去重
  return [...new Set(mentions)];
}