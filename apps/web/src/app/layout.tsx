import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || 'https://vartha-kappa.vercel.app'
  ),
  title: 'ವಾರ್ತಾ | Vartha',
  description: 'ಕೊಡಗಿನ ಧ್ವನಿ - The Voice of Kodagu',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
