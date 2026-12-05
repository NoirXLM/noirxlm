import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NoirXLM",
  description: "Private Stellar transfers with Noir UltraHonk proofs",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
