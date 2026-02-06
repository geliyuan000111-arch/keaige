
import React from 'react';
import { Note, CATEGORY_COLORS } from '../types';
import { APP_AVATAR_URL } from '../App';

interface SidebarProps {
  notes: Note[];
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ notes, selectedCategory, onSelectCategory }) => {
  const categoryStats = notes.reduce((acc, note) => {
    // 排除系统消息类别，不计入统计也不在侧边栏显示
    if (note.category === '系统') return acc;
    acc[note.category] = (acc[note.category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const categories = Object.keys(categoryStats).sort();

  return (
    <div className="w-full md:w-64 bg-white border-r border-gray-200 h-full flex flex-col p-6 overflow-y-auto">
      <div className="flex items-center gap-3 mb-10 px-2">
        <div 
          className="w-10 h-10 bg-white border-2 rounded-lg flex items-center justify-center shadow-md overflow-hidden"
          style={{ borderColor: '#FFE0E3' }}
        >
          {/* 展示原图，不加额外风格叠加 */}
          <img src={APP_AVATAR_URL} alt="Logo" className="w-full h-full object-cover" />
        </div>
        <h1 className="text-xl font-bold text-gray-800 tracking-tight">StarGarret</h1>
      </div>

      <div className="space-y-1">
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4 px-2">对话连接</h3>
        
        <button
          onClick={() => onSelectCategory(null)}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-all ${
            selectedCategory === null ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          <span className="flex items-center gap-3">
            <i className="fas fa-paper-plane w-4"></i>
            发消息
          </span>
          <span className="text-xs bg-gray-100 px-2 py-0.5 rounded-full text-gray-500">{notes.length}</span>
        </button>

        <div className="pt-4 pb-2">
          <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-2 mb-2">笔记阁楼</h3>
        </div>

        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => onSelectCategory(cat)}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-all ${
              selectedCategory === cat ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <span className="flex items-center gap-3">
              <span className={`w-2 h-2 rounded-full ${CATEGORY_COLORS[cat]?.split(' ')[0] || 'bg-slate-400'}`}></span>
              {cat}
            </span>
            <span className="text-xs bg-gray-100 px-2 py-0.5 rounded-full text-gray-500">{categoryStats[cat]}</span>
          </button>
        ))}
      </div>

      <div className="mt-auto pt-6 border-t border-gray-100">
        <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase mb-2">我是小叽ちぃ</p>
          <p className="text-xs text-slate-600 leading-relaxed">
            发消息给我吧，我会帮主人分类整理的！叽
          </p>
        </div>
      </div>
    </div>
  );
};
