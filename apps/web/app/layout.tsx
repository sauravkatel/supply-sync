import type { Metadata } from "next";
import { Geist, Google_Sans_Flex } from "next/font/google";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const ember = Google_Sans_Flex({ subsets: ["latin"], variable: "--font-ember", display: "swap" });

export const metadata: Metadata = {
  title: "SupplySync",
  description: "Your inventory, on autopilot.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=(function(v){return v==="light"||v==="dark"||v==="ember-light"||v==="system"?v:"ember-light"})(localStorage.getItem("ss-theme"));var r=t==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):t;document.documentElement.classList.toggle("dark",r==="dark");document.documentElement.classList.toggle("ember-light",r==="ember-light")}catch(e){}`,
          }}
        />
      </head>
      <body className={`${sans.variable} ${ember.variable} font-sans`}>
        {children}
      </body>
    </html>
  );
}
