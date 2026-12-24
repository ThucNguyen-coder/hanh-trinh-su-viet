import type { Metadata } from 'next';
import { AssetManager } from '@/components/admin/asset-manager';

export const metadata: Metadata = { title: 'Tài nguyên 3D' };

export default function Page() {
  return <AssetManager />;
}
