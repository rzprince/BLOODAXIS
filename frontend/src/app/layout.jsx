import "./globals.css";

export const metadata = {
  metadataBase: new URL("https://bloodaxis.vercel.app"),
  title: "BLOODAXIS | Blood Donor and Request Coordination System",
  description:
    "Bangladesh's blood donor and licensed blood bank coordination platform with live location.",
  icons: {
    icon: [
      { url: "/brand/favicon.png?v=3", type: "image/png", sizes: "64x64" },
      { url: "/favicon.ico?v=3", sizes: "any" },
    ],
    shortcut: "/brand/favicon.png?v=3",
    apple: "/brand/apple-touch-icon.png?v=3",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700;9..144,800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Noto+Sans+Bengali:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
