import { Inter, Manrope } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });

export const metadata = {
  title: "Carbon Chain",
  description: "A Carbon Footprint Transparency Platform",
};

export default function RootLayout({ children }) {
  return (
    // Browser extensions add attributes to these two tags before React loads. This ignores
    // attribute differences on them only; mismatches inside the page are still reported.
    <html lang="en" className={`${inter.variable} ${manrope.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
