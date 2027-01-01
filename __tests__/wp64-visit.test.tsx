import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setLanguage } from '../src/i18n';
import VisitsScreen from '../src/features/hr/VisitsScreen';

const mockPost = jest.fn();
const mockFix = jest.fn();
jest.mock('../src/features/attendance/location', () => ({ getFix: () => mockFix() }));
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    me: { userId: 'u-1', roles: [] },
    client: { get: async () => ({ items: [] }), post: (...a: unknown[]) => mockPost(...a) },
  }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));

async function record(share: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <VisitsScreen />
    </QueryClientProvider>,
  );
  await fireEvent.press(await screen.findByText('Record a visit'));
  await fireEvent.changeText(screen.getByLabelText('Village'), 'Sangola');
  await fireEvent.press(screen.getByText('Done'));
  if (share) await fireEvent.press(screen.getByText('Save my location with this visit'));
  await fireEvent.press(screen.getByText('Save visit'));
  await waitFor(() => expect(mockPost).toHaveBeenCalled());
  return mockPost.mock.calls[0][1].body;
}

beforeEach(async () => {
  mockPost.mockReset().mockResolvedValue({});
  mockFix.mockReset().mockResolvedValue({ lat: 17.5, lng: 75.25 });
  await setLanguage('en');
});

it('never reads the location unless asked', async () => {
  expect(await record(false)).not.toHaveProperty('lat');
  expect(mockFix).not.toHaveBeenCalled();
});

it('sends the location with consent when asked', async () => {
  expect(await record(true)).toMatchObject({ lat: '17.5', lng: '75.25', locationConsent: true });
});
