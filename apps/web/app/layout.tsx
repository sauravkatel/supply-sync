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
            __html: `try{var t=(function(v){return v==="light"||v==="dark"||v==="ember"||v==="ember-light"?v:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"})(localStorage.getItem("ss-theme"));document.documentElement.classList.toggle("dark",t==="dark"||t==="ember");document.documentElement.classList.toggle("ember",t==="ember");document.documentElement.classList.toggle("ember-light",t==="ember-light")}catch(e){}`,
          }}
        />
      </head>
      <body className={`${sans.variable} ${ember.variable} font-sans`}>
        {children}
      </body>
    </html>
  );
}
