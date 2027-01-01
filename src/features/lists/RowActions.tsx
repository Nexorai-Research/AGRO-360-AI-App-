import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { Notice, kit } from '@/ui/kit';

/** A row action: `run` does it; `why` is the web's reason when it cannot be pressed (the web greys the button and says why on hover). */
export interface RowAct {
  run?: () => void;
  why?: string;
}

/** The web's View / Edit / Delete buttons of a list row. `name` tells the rows apart for screen readers. */
export function RowActions({
  name,
  view,
  edit,
  remove,
}: {
  name: string;
  view?: () => void;
  edit?: RowAct | null;
  remove?: RowAct | null;
}) {
  const { t } = useTranslation();
  const [why, setWhy] = useState<string | null>(null);
  const button = (key: 'view' | 'edit' | 'delete', a: RowAct) => (
    <Button
      kind="ghost"
      label={t(`wp57.row.${key}`)}
      a11yLabel={t(`wp57.row.${key}Of`, { name })}
      onPress={() => {
        setWhy(a.why ?? null);
        if (!a.why) a.run?.();
      }}
    />
  );
  return (
    <>
      <View style={kit.row}>
        {view ? button('view', { run: view }) : null}
        {edit ? button('edit', edit) : null}
        {remove ? button('delete', remove) : null}
      </View>
      {why ? <Notice tone="warn" text={why} /> : null}
    </>
  );
}
