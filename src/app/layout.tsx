import type { Metadata } from "next";
import { Poppins, Mulish, Instrument_Sans, Spline_Sans_Mono } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/lib/store-context";
import QueryProvider from "@/components/providers/QueryProvider";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
});

const mulish = Mulish({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-mulish",
});

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-instrument",
});

const splineSansMono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-spline-mono",
});

export const metadata: Metadata = {
  title: "Artes Design Online",
  description: "Gerenciamento de imagens para clientes",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${poppins.variable} ${mulish.variable} ${instrumentSans.variable} ${splineSansMono.variable}`}
    >
      <body className={`${instrumentSans.className} antialiased`}>
        <StoreProvider>
          <QueryProvider>
            {children}
          </QueryProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
