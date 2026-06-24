import { create } from 'zustand';

interface TabItem {
  key: string;
  title: string;
  closable: boolean;
}

interface TabState {
  tabs: TabItem[];
  activeKey: string;
  addTab: (key: string, title: string) => void;
  removeTab: (key: string) => void;
  setActiveKey: (key: string) => void;
  removeOtherTabs: (key: string) => void;
  removeRightTabs: (key: string) => void;
  removeAllTabs: () => void;
}

const useTabStore = create<TabState>((set, _get) => ({
  tabs: [{ key: '/', title: '仪表盘', closable: false }],
  activeKey: '/',
  addTab: (key, title) => set((state) => {
    if (state.tabs.some(t => t.key === key)) return { activeKey: key };
    return { tabs: [...state.tabs, { key, title, closable: key !== '/' }], activeKey: key };
  }),
  removeTab: (key) => set((state) => {
    if (key === '/') return state;
    const idx = state.tabs.findIndex(t => t.key === key);
    const newTabs = state.tabs.filter(t => t.key !== key);
    let newActiveKey = state.activeKey;
    if (state.activeKey === key) {
      newActiveKey = newTabs[Math.min(idx, newTabs.length - 1)]?.key || '/';
    }
    return { tabs: newTabs, activeKey: newActiveKey };
  }),
  setActiveKey: (key) => set({ activeKey: key }),
  removeOtherTabs: (key) => set((state) => ({
    tabs: state.tabs.filter(t => !t.closable || t.key === key),
    activeKey: key,
  })),
  removeRightTabs: (key) => set((state) => {
    const idx = state.tabs.findIndex(t => t.key === key);
    return {
      tabs: state.tabs.filter((t, i) => !t.closable || i <= idx),
      activeKey: key,
    };
  }),
  removeAllTabs: () => set((state) => ({
    tabs: state.tabs.filter(t => !t.closable),
    activeKey: '/',
  })),
}));

export default useTabStore;
