import Image from "next/image";

/** The public setter link's frame: just the Teal header above the Add a lead form. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="flex items-center justify-center gap-2.5 border-b border-line bg-surface px-4 py-3">
        <Image src="/brand/logo.png" alt="" width={32} height={32} className="rounded-lg" />
        <span className="text-[15px] font-bold">Teal Roofing</span>
      </header>
      {children}
    </div>
  );
}
