import type { Metadata } from 'next';
import { Dashboard } from '@/features/habits/Dashboard';

export const metadata: Metadata = { title: 'Today' };

export default function DashboardPage() {
  return <Dashboard />;
}
