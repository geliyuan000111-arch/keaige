
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatMessage } from './components/ChatMessage';
import { NoteListItem } from './components/NoteListItem';
import { Note, DEFAULT_CATEGORY, CATEGORY_COLORS } from './types';
import { parseNoteWithAI, searchNotesWithAI, fetchLinkMetadata } from './services/geminiService';

export const APP_AVATAR_URL = "https://i.imgur.com/4g1ycZQ.png";

const App: React.FC = () => {
  const [notes, setNotes] = useState<Note[]>(() => {
    const saved = localStorage.getItem('smart_notes');
    return saved ? JSON.parse(saved) : [];
  });
  const [inputValue, setInputValue] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [eggDeletingId, setEggDeletingId] = useState<string | null>(null);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const usedCommands = useMemo(() => {
    const initialCommands = ['/待办', '/有用', '/碎碎念', '/稍后看', '/aha-moment'];
    const commands = new Set<string>(initialCommands);
    notes.forEach(note => {
      if (note.category === '系统') return;
      const match = note.rawInput.match(/^\/(\S+)/);
      if (match) {
        commands.add(match[0]);
      }
    });
    return Array.from(commands);
  }, [notes]);

  useEffect(() => {
    const checkSpecialDates = () => {
      const now = new Date();
      const month = now.getMonth() + 1;
      const day = now.getDate();
      const year = now.getFullYear();
      const dateKey = `${month}-${day}`;
      const lastEggKey = `last_egg_sent_${year}`;
      const savedEggDate = localStorage.getItem(lastEggKey);
      
      let greeting = '';
      if (month === 3 && day === 30 && savedEggDate !== dateKey) {
        greeting = '生日快乐';
      } else if (month === 12 && day === 25 && savedEggDate !== dateKey) {
        greeting = '圣诞快乐';
      }

      if (greeting) {
        const systemGreeting: Note = {
          id: `egg-${Date.now()}`,
          category: '系统',
          content: greeting,
          rawInput: `System:${greeting}`,
          timestamp: Date.now(),
        };
        setNotes(prev => [...prev, systemGreeting]);
        localStorage.setItem(lastEggKey, dateKey);
      }
    };
    checkSpecialDates();
  }, []);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current && !selectedCategory) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedCategory]);

  useEffect(() => {
    localStorage.setItem('smart_notes', JSON.stringify(notes));
    if (!selectedCategory) {
      scrollToBottom();
    }
  }, [notes, selectedCategory, scrollToBottom]);

  useEffect(() => {
    if (pendingMessage) {
      scrollToBottom();
    }
  }, [pendingMessage, scrollToBottom]);

  const handleAction = async () => {
    if (!inputValue.trim() || isProcessing) return;

    const query = inputValue.trim();
    setInputValue('');

    // --- 彩蛋逻辑：情绪回复 ---
    const emotionalKeywords = ['呜呜', '想哭', '难过', '累了', '不开心'];
    if (emotionalKeywords.some(keyword => query.includes(keyword))) {
      const userMsg: Note = {
        id: `user-emo-${Date.now()}`,
        category: '系统',
        content: query,
        rawInput: query,
        timestamp: Date.now(),
      };
      const replyMsg: Note = {
        id: `reply-emo-${Date.now() + 1}`,
        category: '系统',
        content: '抱抱～叽',
        rawInput: 'System:抱抱～叽',
        timestamp: Date.now() + 1,
      };
      setNotes(prev => [...prev, userMsg, replyMsg]);
      return;
    }

    // --- 彩蛋逻辑：我很想你 (支持任意名称) ---
    const missYouRegex = /^(.+)，我很想你$/;
    if (missYouRegex.test(query)) {
      const userMsg: Note = {
        id: `user-hh-${Date.now()}`,
        category: '系统',
        content: query,
        rawInput: query,
        timestamp: Date.now(),
      };
      const replyMsg: Note = {
        id: `reply-hh-${Date.now() + 1}`,
        category: '系统',
        content: '往前看吧，别总停在过去了，前面更有趣。',
        rawInput: 'System:往前看吧，别总停在过去了，前面更有趣。',
        timestamp: Date.now() + 1,
      };
      setNotes(prev => [...prev, userMsg, replyMsg]);
      return;
    }

    // --- 彩蛋逻辑：删除对话逻辑 ---
    const lastNote = notes[notes.length - 1];
    const isSpecialReplyActive = lastNote?.category === '系统' && lastNote?.content === '往前看吧，别总停在过去了，前面更有趣。';
    
    if (query === '我往前走了' || (query === '好的' && isSpecialReplyActive)) {
      // 查找最近的一个“我很想你”消息作为滚动目标
      const targetNote = [...notes].reverse().find(n => n.category === '系统' && missYouRegex.test(n.content));
      
      if (targetNote) {
        const element = document.getElementById(`chat-msg-${targetNote.id}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          
          // 标记需要闪烁的消息ID（包含触发词和系统的固定回复）
          const idsToFlash = notes
            .filter(n => n.category === '系统' && (missYouRegex.test(n.content) || n.content === '往前看吧，别总停在过去了，前面更有趣。'))
            .map(n => n.id)
            .join(',');
          
          setEggDeletingId(idsToFlash);

          setTimeout(() => {
            setNotes(prev => prev.filter(n => 
              !(n.category === '系统' && (missYouRegex.test(n.content) || n.content === '往前看吧，别总停在过去了，前面更有趣。'))
            ));
            setEggDeletingId(null);
          }, 1500);
        }
      } else {
        // 后备逻辑：如果没有找到目标，直接清理所有符合的内容
        setNotes(prev => prev.filter(n => 
          !(n.category === '系统' && (missYouRegex.test(n.content) || n.content === '往前看吧，别总停在过去了，前面更有趣。'))
        ));
      }
      return;
    }

    // --- 常规逻辑 ---
    if (selectedCategory) {
      setIsProcessing(true);
      const categoryNotes = notes.filter(n => n.category === selectedCategory);
      try {
        const matchId = await searchNotesWithAI(query, categoryNotes.map(n => ({id: n.id, content: n.content})));
        let finalId = matchId;
        if (!finalId) {
          const keywordMatch = categoryNotes.find(n => 
            n.content.toLowerCase().includes(query.toLowerCase()) || 
            (n.remark && n.remark.toLowerCase().includes(query.toLowerCase()))
          );
          finalId = keywordMatch?.id || null;
        }
        if (finalId) {
          const element = document.getElementById(`note-${finalId}`);
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setHighlightedId(finalId);
            setTimeout(() => setHighlightedId(null), 2500);
          }
        }
      } catch (err) {
        console.error("Search Action Error:", err);
      } finally {
        setIsProcessing(false);
      }
    } else {
      setPendingMessage(query);
      setIsProcessing(true);
      try {
        const commandMatch = query.match(/^\/(\S+)\s+(.*)$/);
        let category, content;
        
        if (commandMatch) {
          category = commandMatch[1];
          content = commandMatch[2];
        } else {
          const parsed = await parseNoteWithAI(query);
          category = parsed.category;
          content = parsed.content;
        }

        const isUrl = /^(https?:\/\/[^\s]+)/.test(content.trim());
        const noteId = Date.now().toString();
        const newNote: Note = {
          id: noteId,
          category,
          content,
          rawInput: query,
          timestamp: Date.now(),
          isParsing: isUrl
        };

        setNotes(prev => [...prev, newNote]);

        if (isUrl) {
          fetchLinkMetadata(content.trim()).then(metadata => {
            setNotes(prev => prev.map(n => n.id === noteId ? { ...n, linkMetadata: metadata, isParsing: false } : n));
          });
        }
      } catch (error) {
        console.error(error);
      } finally {
        setPendingMessage(null);
        setIsProcessing(false);
      }
    }
  };

  const handleCommandClick = (cmd: string) => {
    setInputValue(cmd + ' ');
    inputRef.current?.focus();
  };

  const handleDeleteNote = (id: string) => {
    setNotes(prev => prev.filter(n => n.id !== id));
  };

  const handleToggleComplete = (id: string) => {
    setNotes(prev => prev.map(n => n.id === id ? { ...n, isCompleted: !n.isCompleted } : n));
  };

  const handleUpdateRemark = (id: string, remark: string) => {
    setNotes(prev => prev.map(n => n.id === id ? { ...n, remark } : n));
  };

  const filteredNotes = selectedCategory 
    ? notes.filter(n => n.category === selectedCategory)
    : notes;

  const isUrl = /^(https?:\/\/[^\s]+)/.test(inputValue.trim());

  const inputPlaceholder = useMemo(() => {
    if (isProcessing && selectedCategory) return "正在检索中...";
    if (isProcessing) return "正在努力分类中...叽";
    if (selectedCategory) return `在 "${selectedCategory}" 中 AI 检索...`;
    return "输入内容 或者  /指令+内容吧";
  }, [isProcessing, selectedCategory]);

  return (
    <div className="flex flex-col md:flex-row h-screen bg-gray-50 overflow-hidden">
      <Sidebar 
        notes={notes} 
        selectedCategory={selectedCategory} 
        onSelectCategory={setSelectedCategory} 
      />

      <main className="flex-1 flex flex-col min-w-0 bg-[#f8fafc]">
        <header className="px-6 py-4 bg-white border-b border-gray-200 z-10 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full ${selectedCategory ? 'bg-indigo-500' : 'bg-green-500 animate-pulse'}`}></div>
            <div>
              <h2 className="text-sm font-bold text-gray-800">
                {selectedCategory ? `${selectedCategory}` : '小叽ちぃ'}
              </h2>
              <p className="text-[10px] text-gray-400 uppercase tracking-widest font-medium">
                {selectedCategory ? `${filteredNotes.length} 条记录` : '7/24 always online'}
              </p>
            </div>
          </div>
        </header>

        <div 
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-4 md:px-8 pt-6 pb-8 scroll-smooth"
        >
          <div className="max-w-3xl mx-auto h-full">
            {selectedCategory === null ? (
              <>
                {notes.length === 0 && !pendingMessage && (
                  <div className="h-full flex flex-col items-center justify-center text-center opacity-80">
                    <div 
                      className="w-24 h-24 bg-white rounded-xl flex items-center justify-center mb-6 shadow-md border-4 overflow-hidden"
                      style={{ borderColor: '#FFE0E3' }}
                    >
                      <img src={APP_AVATAR_URL} alt="Logo" className="w-full h-full object-cover" />
                    </div>
                    <h3 className="text-gray-800 font-semibold mb-2">把你告诉我</h3>
                  </div>
                )}
                
                {notes.map(note => (
                  <ChatMessage 
                    key={note.id} 
                    note={note} 
                    onDelete={handleDeleteNote}
                    isDeleting={eggDeletingId?.includes(note.id)}
                  />
                ))}

                {pendingMessage && (
                  <div className="flex flex-col gap-4 mb-8">
                    <div className="flex justify-end">
                      <div className="max-w-[80%] md:max-w-[70%] bg-indigo-600 text-white rounded-2xl rounded-tr-none px-4 py-3 shadow-sm">
                        <p className="text-sm md:text-base whitespace-pre-wrap">{pendingMessage}</p>
                      </div>
                    </div>
                    <div className="flex justify-start">
                      <div className="flex gap-3 max-w-[85%] md:max-w-[75%] items-start animate-pulse">
                        <div className="w-8 h-8 rounded-full overflow-hidden border border-gray-200 flex-shrink-0 shadow-sm">
                          <img src={APP_AVATAR_URL} alt="Avatar" className="w-full h-full object-cover" />
                        </div>
                        <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm text-xs text-indigo-400 font-medium flex items-center gap-2">
                           正在努力分类中...叽
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between mb-6 pb-2 border-b border-gray-100">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">内容详情</h3>
                  <div className="flex items-center gap-2">
                    {isProcessing && (
                      <span className="text-[10px] text-indigo-400 animate-pulse font-bold">
                        AI 检索中...
                      </span>
                    )}
                    <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold">
                      {selectedCategory}
                    </span>
                  </div>
                </div>
                {filteredNotes.length > 0 ? (
                  <div className="grid gap-3">
                    {filteredNotes.map(note => (
                      <NoteListItem 
                        key={note.id} 
                        note={note} 
                        isHighlighted={highlightedId === note.id}
                        onDelete={handleDeleteNote} 
                        onToggleComplete={handleToggleComplete}
                        onUpdateRemark={handleUpdateRemark}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 opacity-40">
                    <i className="fas fa-folder-open text-4xl mb-4"></i>
                    <p className="text-sm">该分类下暂无笔记</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="p-4 md:px-6 md:pb-6 md:pt-4 bg-white border-t border-gray-100 shadow-sm relative z-20">
          <div className="max-w-3xl mx-auto">
            {!selectedCategory && usedCommands.length > 0 && (
              <div className="flex items-center gap-2 mb-3 overflow-x-auto no-scrollbar pb-1">
                <span className="text-[10px] text-gray-400 font-bold uppercase whitespace-nowrap mr-1">常用指令:</span>
                {usedCommands.map(cmd => (
                  <button
                    key={cmd}
                    onClick={() => handleCommandClick(cmd)}
                    className="flex-shrink-0 px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-full text-xs font-medium border border-indigo-100 transition-all active:scale-95"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            )}

            <div className={`relative group rounded-2xl border transition-all 
              ${isProcessing ? 'bg-gray-100 border-gray-200' : 'bg-slate-50 border-gray-200 focus-within:ring-4 focus-within:ring-indigo-500/5 focus-within:border-indigo-300 focus-within:bg-white'}
            `}>
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAction()}
                placeholder={inputPlaceholder}
                className="w-full bg-transparent py-4 pl-6 pr-16 focus:outline-none text-gray-700 placeholder:text-gray-400"
                disabled={isProcessing}
              />
              <div className="absolute right-2 top-2 bottom-2">
                <button
                  onClick={handleAction}
                  disabled={!inputValue.trim() || isProcessing}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-100 disabled:text-gray-400 text-white rounded-xl w-12 h-full transition-all flex items-center justify-center shadow-md active:scale-95"
                >
                  {isProcessing ? (
                    <i className="fas fa-circle-notch fa-spin text-sm"></i>
                  ) : (
                    <i className={selectedCategory ? "fas fa-search" : "fas fa-arrow-up"}></i>
                  )}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center gap-6 mt-3 text-[9px] text-gray-400 uppercase tracking-[0.2em] font-bold">
              {selectedCategory ? (
                <span className={`flex items-center gap-1 ${isProcessing ? 'text-indigo-400' : ''}`}>
                  <i className="fas fa-magic text-purple-400"></i> AI 语义搜索模式
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <i className={`fas ${isUrl ? 'fa-link text-indigo-400' : 'fa-bolt text-amber-400'}`}></i> 
                  {isUrl ? 'AI 智能分类' : 'AI 实时分类模式'}
                </span>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
