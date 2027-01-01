// Screens read the safe-area insets; tests have no native window, so use the library's own mock.
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

// The clipboard is a native module that the test runner does not have.
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

// List filters sit behind a "Filters" button. The screen tests work with the panel open; __tests__/filter-box.test.tsx tests the button itself.
jest.mock('./src/ui/FilterBox', () => ({ FilterBox: ({ children }: { children: unknown }) => children }));
