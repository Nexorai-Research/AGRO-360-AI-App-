import TransactionsScreen from '@/features/shell/TransactionsScreen';
import { useOpensSetupFirst } from '@/features/shopsetup/useOpensSetupFirst';

export default function Home() {
  useOpensSetupFirst();
  return <TransactionsScreen />;
}
