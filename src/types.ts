import type { StyleOverrides } from './three/styles';

export interface Sect {
  id: string;
  name: string;
  short_desc: string;
  description: string;
  style: string;
  sort_order: number;
}

export interface Temple {
  id: string;
  sect_id: string;
  slug: string;
  name: string;
  province: string;
  description: string;
  size: 1 | 2 | 3;
  map_x: number;
  map_y: number;
  style_overrides: StyleOverrides | null;
  visit_count: number;
  /** Tổng điểm phước sương (có sau migration shop_wallet). */
  donation_total?: number;
}

export type OfferingKind = 'incense' | 'flower' | 'fruit' | 'lamp' | 'bell' | 'votive';

export interface Prayer {
  id: number;
  temple_id: string;
  display_name: string;
  content: string;
  created_at: string;
}

export interface AppUser {
  id: string;
  name: string;
  email?: string;
}

export const SIZE_LABEL: Record<number, string> = { 1: 'Tiểu tự', 2: 'Trung tự', 3: 'Đại tự' };
