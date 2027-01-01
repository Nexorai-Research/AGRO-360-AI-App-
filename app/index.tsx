import HomeScreen from '@/features/home/HomeScreen';
import { useOpensSetupFirst } from '@/features/shopsetup/useOpensSetupFirst';

export default function Home() {
  useOpensSetupFirst();
  return <HomeScreen />;
}
