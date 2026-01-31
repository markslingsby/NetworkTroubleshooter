import { create } from 'zustand';
import type { AppState, TestResult, TestProgress, QuickCheckResult, OfflineState } from '@/types';

const initialTestProgress: TestProgress = {
  stage: 'idle',
  progress: 0,
  currentTest: '',
  completed: [],
};

const initialOfflineState: OfflineState = {
  isOffline: false,
  pendingSyncCount: 0,
  lastSyncTime: null,
  syncInProgress: false,
};

// Extended app state with offline support
interface ExtendedAppState extends AppState {
  // Offline state
  offlineState: OfflineState;
  setOfflineState: (state: OfflineState) => void;
  updateOfflineState: (partial: Partial<OfflineState>) => void;
}

export const useAppStore = create<ExtendedAppState>((set) => ({
  // Current test state
  currentTest: null,
  testProgress: initialTestProgress,

  // Quick check state
  quickCheck: null,

  // History state
  testHistory: [],
  historyLoading: false,

  // Offline state
  offlineState: initialOfflineState,

  // Actions
  setCurrentTest: (test: TestResult | null) =>
    set({ currentTest: test }),

  setTestProgress: (progress: TestProgress) =>
    set({ testProgress: progress }),

  setQuickCheck: (check: QuickCheckResult | null) =>
    set({ quickCheck: check }),

  setTestHistory: (history: TestResult[]) =>
    set({ testHistory: history }),

  addTestToHistory: (test: TestResult) =>
    set((state) => ({
      testHistory: [test, ...state.testHistory],
    })),

  setHistoryLoading: (loading: boolean) =>
    set({ historyLoading: loading }),

  setOfflineState: (offlineState: OfflineState) =>
    set({ offlineState }),

  updateOfflineState: (partial: Partial<OfflineState>) =>
    set((state) => ({
      offlineState: { ...state.offlineState, ...partial },
    })),

  reset: () =>
    set({
      currentTest: null,
      testProgress: initialTestProgress,
      quickCheck: null,
      testHistory: [],
      historyLoading: false,
      offlineState: initialOfflineState,
    }),
}));
