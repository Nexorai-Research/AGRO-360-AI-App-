import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { setLanguage } from '../src/i18n';
import { FilterBox } from '../src/ui/FilterBox';

jest.unmock('../src/ui/FilterBox');

beforeEach(async () => {
  await setLanguage('en');
});

describe('filter box', () => {
  it('keeps the filters hidden until the button is pressed, and hides them again', async () => {
    await render(
      <FilterBox>
        <Text>status chips</Text>
      </FilterBox>,
    );
    expect(screen.queryByText('status chips')).toBeNull();
    await fireEvent.press(screen.getByTestId('filters-button'));
    expect(screen.getByText('status chips')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filters-button'));
    expect(screen.queryByText('status chips')).toBeNull();
  });
});
