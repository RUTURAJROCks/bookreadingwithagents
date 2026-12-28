import type { Metadata } from 'next';
import { Check } from '@/components/Check';

export const metadata: Metadata = { title: 'Check Sarvam', robots: { index: false } };

export default function CheckPage() {
  return <Check />;
}
