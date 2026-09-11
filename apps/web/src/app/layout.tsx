import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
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
