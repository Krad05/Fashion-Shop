import "./style.css";
export const metadata = {
  title: "Fashion Shop — Unisex Studio",
  description: "Thời trang unisex • Fashion Shop",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
