/** Shown the moment you switch tabs in the setter portal, until the page is ready. */
export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading" className="flex flex-col gap-5 px-4 pt-6 sm:px-8 sm:pt-8">
      <div className="h-8 w-40 rounded-lg bg-[#E3E9E9] motion-safe:animate-pulse" />
      <div className="h-4 w-72 max-w-full rounded bg-[#EBEFEF] motion-safe:animate-pulse" />
      <div className="mt-2 h-[320px] rounded-2xl bg-[#EBEFEF] motion-safe:animate-pulse" />
    </main>
  );
}
