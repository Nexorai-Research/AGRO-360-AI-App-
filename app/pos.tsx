import { useLocalSearchParams } from 'expo-router';
import PosScreen from '@/features/pos/PosScreen';

/** The counter. A `reorder` param (web parity 11.7) carries a customer and lines from the purchase history; `editId` and `editReason` open a bill for editing. */
export default function PosRoute() {
  const p = useLocalSearchParams<{ reorder?: string; editId?: string; editReason?: string }>();
  const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
  return <PosScreen reorder={text(p.reorder)} editId={text(p.editId)} editReason={text(p.editReason)} />;
}
