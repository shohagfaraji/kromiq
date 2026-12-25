import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Kromiq | On-call roster', description: 'Constraint-based monthly on-call roster generator' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
