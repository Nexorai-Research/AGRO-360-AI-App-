import { ApiError } from '@/api/errors';
import { useFailureText } from '../hr/kit';
import { useStk } from './kit';

/** The words for a refused request: the scan codes in plain language, then the server's own sentence. */
export function useBulkError() {
  const { t } = useStk();
  const failText = useFailureText();
  return (e: unknown) => {
    const known = e instanceof ApiError ? t(`wp49.err.${e.code}`, { defaultValue: '' }) : '';
    const said = e instanceof ApiError && e.status > 0 && e.message !== e.code ? ` (${e.message})` : '';
    return `${known || failText(e)}${said}`;
  };
}
