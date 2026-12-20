import type { Metadata, Viewport } from "next";
import { Anton, Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { UiProvider } from "@/components/ui";
import AutoTranslate from "@/components/AutoTranslate";

// Inter: Azərbaycan hərflərinin hamısını (ə, ğ, ı, İ, ö, ş, ü, ç) dəstəkləyir
const inter = Inter({ subsets: ["latin", "latin-ext", "cyrillic"], display: "swap" });
// Karusel afişalarının iri başlıq şrifti
const anton = Anton({ weight: "400", subsets: ["latin", "latin-ext"], display: "swap", variable: "--font-poster" });

export const metadata: Metadata = {
  title: { default: "Tworing", template: "%s · Tworing" },
  description: "Müəllim və tələbələr üçün təhsil platforması — testlər, videodərslər, qruplar və coin sistemi.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfa" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0c14" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="az" suppressHydrationWarning>
      <head>
        {/* Gecə/gündüz: seçim (ThemeToggle) və ya sistem rejimi – ilk çəkilişdən əvvəl, ağ "yanıb-sönmə" olmasın */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("tworing-theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`,
          }}
        />
        {/* Seçilmiş dil AZ deyilsə, səhifə tərcümə olunana qədər gizlədilir (köhnə dil “yanıb-sönməsin”); 1.5 san sonra hər halda göstərilir */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var l=localStorage.getItem("eduflow-lang");if(l&&l!=="AZ"){var d=document.documentElement;d.lang=l.toLowerCase();d.classList.add("i18n-pending");setTimeout(function(){d.classList.remove("i18n-pending")},1500)}}catch(e){}`,
          }}
        />
      </head>
      <body className={`${inter.className} ${anton.variable}`}>
        <AuthProvider>
          <UiProvider>{children}</UiProvider>
        </AuthProvider>
        <AutoTranslate />
      </body>
    </html>
  );
}
