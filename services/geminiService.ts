
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

export interface ParsedNote {
  category: string;
  content: string;
}

/**
 * 快速分类：仅根据文本或URL进行初步分类，不进行深度网页读取
 */
export const parseNoteWithAI = async (input: string): Promise<ParsedNote> => {
  const isUrl = /^(https?:\/\/[^\s]+)/.test(input.trim());
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Parse the following note input into a category and content. 
           Input: "${input}"
           Standard categories: 想法 (Idea), 待办 (Todo), 工作 (Work), 生活 (Life), 学习 (Study), 链接 (Link), 其他 (Other).
           If it's a URL, categorize as "链接".
           Pick the most suitable Chinese category name.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING, description: "The single word category name in Chinese" },
            content: { type: Type.STRING, description: "The refined text content" }
          },
          required: ["category", "content"]
        }
      }
    });

    const parsed = JSON.parse(response.text.trim()) as ParsedNote;
    return parsed;
  } catch (error) {
    console.error("AI Fast Parsing Error:", error);
    return { category: isUrl ? '链接' : '其他', content: input };
  }
};

/**
 * 深度解析链接：使用 Google Search 获取网页元数据
 */
export const fetchLinkMetadata = async (url: string): Promise<any> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `The user provided a link: "${url}". 
           Use your search tool to find information about this URL.
           Extract the article title and a concise summary of the content.`,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING, description: "A summary of the article content" },
            siteName: { type: Type.STRING }
          },
          required: ["title", "description", "siteName"]
        }
      }
    });

    const metadata = JSON.parse(response.text.trim());
    return { ...metadata, url };
  } catch (error) {
    console.error("AI Metadata Fetch Error:", error);
    return {
      title: "网页内容",
      description: "解析失败，点击链接查看原文。",
      siteName: new URL(url).hostname,
      url
    };
  }
};

export const searchNotesWithAI = async (query: string, notes: {id: string, content: string}[]): Promise<string | null> => {
  if (notes.length === 0) return null;
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `You are a search assistant. Given a list of notes and a search query, find the ID of the single most relevant note.
      Query: "${query}"
      Notes: ${JSON.stringify(notes)}
      
      Return a JSON object with a key "matchId". If no match is found, set "matchId" to null.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matchId: { type: Type.STRING, nullable: true }
          },
          required: ["matchId"]
        }
      }
    });

    const text = response.text.trim();
    const result = JSON.parse(text);
    return result.matchId || null;
  } catch (error) {
    console.error("AI Search Error:", error);
    return null;
  }
};
