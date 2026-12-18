import { Inter, Manrope, Noto_Sans_Devanagari, Noto_Sans_Gujarati } from "next/font/google";
import { LanguageProvider } from "@/components/i18n/LanguageProvider";
import LanguageSwitcher from "@/components/i18n/LanguageSwitcher";
import ChatWidget from "@/components/chat/ChatWidget";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });
// Downloaded only when Gujarati or Hindi text is shown.
const gujarati = Noto_Sans_Gujarati({ subsets: ["gujarati"], variable: "--font-gujarati", preload: false });
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-devanagari", preload: false });

export const metadata = {
  title: "Carbon Chain",
  description: "A Carbon Footprint Transparency Platform",
};

export default function RootLayout({ children }) {
  return (
    // Browser extensions add attributes to these two tags before React loads. This ignores
    // attribute differences on them only; mismatches inside the page are still reported.
    <html lang="en" className={`${inter.variable} ${manrope.variable} ${gujarati.variable} ${devanagari.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <LanguageProvider>
          {/* Fixed, outside every page, so it stays in the same place while the page scrolls. */}
          <LanguageSwitcher className="fixed top-3 right-3 z-50 shadow-soft print:hidden" />
          {children}
          <ChatWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}
