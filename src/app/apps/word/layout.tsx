import { Suspense } from "react";
export const metadata = { title: "Word" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense>{children}</Suspense>;
}
