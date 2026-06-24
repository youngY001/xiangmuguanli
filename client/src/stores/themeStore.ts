import { create } from 'zustand';

type Theme = 'light' | 'dark' | 'system';

interface ThemeState {
  theme: Theme;
  systemPreference: 'light' | 'dark';
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

function getSystemPreference(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveTheme(theme: Theme): 'light' | 'dark' {
  return theme === 'system' ? getSystemPreference() : theme;
}

function applyTheme(resolved: 'light' | 'dark'): void {
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function getInitialTheme(): Theme {
  try {
    const stored = localStorage.getItem('theme');
    if (stored === 'dark' || stored === 'light' || stored === 'system') {
      return stored;
    }
  } catch {
    // localStorage 读取可能因隐私模式或存储被禁用而失败，使用默认主题即可
    console.warn('读取 localStorage 主题配置失败，将使用默认主题');
  }
  return 'light';
}

const initialTheme = getInitialTheme();
const initialResolved = resolveTheme(initialTheme);
applyTheme(initialResolved);

const useThemeStore = create<ThemeState>((set, get) => ({
  theme: initialTheme,
  systemPreference: getSystemPreference(),
  resolvedTheme: initialResolved,
  setTheme: (theme) => {
    localStorage.setItem('theme', theme);
    const resolved = resolveTheme(theme);
    set({ theme, resolvedTheme: resolved });
    applyTheme(resolved);
  },
  toggleTheme: () => {
    const { theme } = get();
    const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    get().setTheme(next);
  },
}));

if (typeof window !== 'undefined') {
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = (e: MediaQueryListEvent) => {
    const pref = e.matches ? 'dark' : 'light';
    const store = useThemeStore.getState();
    if (store.theme === 'system') {
      useThemeStore.setState({ systemPreference: pref, resolvedTheme: pref });
      applyTheme(pref);
    } else {
      useThemeStore.setState({ systemPreference: pref });
    }
  };
  mediaQuery.addEventListener('change', handler);
}

export default useThemeStore;