import type { Metadata } from 'next';
import { AdminEvents } from '@/features/admin/AdminEvents';

export const metadata: Metadata = { title: 'Events' };

export default function AdminPage() {
  return <AdminEvents />;
}
