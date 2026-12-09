"use client";

import { useRouter, useSearchParams } from "next/navigation";
import WordApp from "@/components/word/WordApp";

/** Word tətbiqi — bütün ekranı tutur. ?back=<ünvan> verilsə "Geri" ora qaytarır. */
export default function WordPage() {
  const router = useRouter();
  const back = useSearchParams().get("back");
  const safeBack = back && back.startsWith("/") && !back.startsWith("//") ? back : null;
  return (
    <div className="fixed inset-0 z-[60] bg-white">
      <WordApp onExit={() => (safeBack ? router.push(safeBack) : router.back())} exitLabel="Mövzuya qayıt" />
    </div>
  );
}
