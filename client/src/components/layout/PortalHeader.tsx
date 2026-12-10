import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../app/store';

export function PortalHeader({ showAuthLinks = true }: { showAuthLinks?: boolean }) {
  const { user, theme, toggleTheme } = useAppStore();
  const { i18n } = useTranslation();

  const changeLang = (lng: string) => {
    i18n.changeLanguage(lng);
    localStorage.setItem('ss_lang', lng);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-borderbrand dark:border-slate-800">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-navy flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <span className="font-display font-bold text-base text-navy dark:text-white">
              SmartStudio AI
            </span>
            <span className="hidden sm:inline-block ml-2 text-xs text-slatebrand">
              Every Memory, Automatically Found.
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2.5">
          <select
            value={i18n.language}
            onChange={(e) => changeLang(e.target.value)}
            aria-label="Select Language"
            className="rounded-lg border border-borderbrand dark:border-slate-700 bg-canvas dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-navy dark:text-white"
          >
            <option value="en">EN</option>
            <option value="hi">हिन्दी</option>
            <option value="gu">ગુજરાતી</option>
          </select>

          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-borderbrand dark:border-slate-700 text-slatebrand hover:text-navy dark:hover:text-white"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {showAuthLinks && (
            <>
              <Link
                to="/portal"
                className="hidden sm:inline-flex px-3.5 py-2 rounded-[10px] text-xs font-semibold text-violet-600 bg-lavender hover:bg-violet-100"
              >
                Find My Photos
              </Link>
              <Link
                to={user?.role === 'studio' ? '/studio' : user?.role === 'admin' ? '/admin' : '/login'}
                className="px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-navy text-white hover:bg-slate-800"
              >
                {user ? 'Dashboard' : 'Studio Login'}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
