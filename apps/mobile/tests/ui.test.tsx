import { act, fireEvent, render } from '@testing-library/react-native';
import { Field, StatusBadge, SlaIndicator } from '@/components/ui';
import { ThemeProvider } from '@/theme/theme-provider';

describe('semantic ticket components', () => {
  it('renders unknown status safely with its code', async () => {
    const view = render(
      <ThemeProvider>
        <StatusBadge
          status={{ code: 2287, key: 'unknown', label: 'Status desconhecido', mutable: false }}
        />
      </ThemeProvider>
    );
    await act(async () => Promise.resolve());
    expect(view.getByText('Status desconhecido (2287)')).toBeTruthy();
  });

  it('renders SLA with text instead of color only', async () => {
    const view = render(
      <ThemeProvider>
        <SlaIndicator sla={{ state: 'overdue' }} />
      </ThemeProvider>
    );
    await act(async () => Promise.resolve());
    expect(view.getByText('Vencido')).toBeTruthy();
  });

  it('keeps editable text native while reporting changes to the form', async () => {
    const onChangeText = jest.fn();
    const view = render(
      <ThemeProvider>
        <Field
          testID="native-field"
          label="Descricao"
          value="Texto inicial"
          onChangeText={onChangeText}
        />
      </ThemeProvider>
    );
    await act(async () => Promise.resolve());

    const input = view.getByTestId('native-field');
    expect(input.props.value).toBeUndefined();
    expect(input.props.defaultValue).toBe('Texto inicial');

    fireEvent.changeText(input, 'Texto digitado rapidamente');
    expect(onChangeText).toHaveBeenLastCalledWith('Texto digitado rapidamente');
  });
});
