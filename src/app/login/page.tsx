import type { Metadata } from "next";
import Image from "next/image";
import { safeNext } from "@/domain/roles";
import { LoginForm } from "./login-form";
import { BrandArtLoader } from "./brand-art-loader";

export const metadata: Metadata = { title: "Sign in · Teal Roofing" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);

  return (
    <div className="flex min-h-dvh flex-wrap">
      <section
        aria-label="Teal Roofing"
        className="relative flex min-h-[360px] flex-[1_1_520px] flex-col justify-between overflow-hidden bg-ink px-8 py-10 text-white sm:px-14 sm:py-14"
      >
        <BrandArtLoader />
        <div className="relative flex items-center gap-2.5 text-[15px] font-semibold">
          <span className="h-2 w-2 rounded-full bg-brand-bright" />
          Teal Roofing · Operating system
        </div>
        <div className="relative my-10 flex max-w-[460px] flex-col gap-4">
          <p className="text-[34px] font-bold leading-[1.1] tracking-tight sm:text-[44px]">
            Every claim, from signed contingency to final invoice.
          </p>
          <p className="text-base leading-normal text-[#B8C8CA]">
            Pipeline, checklists, files and follow-ups for the whole crew, in one place.
          </p>
          <p className="mt-2 text-[15px] font-semibold text-brand-bright">Roof looking rough? Call the duck!</p>
        </div>
        <div className="relative text-xs text-[#8FA3A5]">© {new Date().getFullYear()} Teal Roofing · Plano, TX</div>
      </section>

      <section className="flex flex-[1_1_440px] items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-[380px] flex-col gap-4">
          <Image src="/brand/logo.png" alt="Teal Roofing" width={132} height={132} priority className="-ml-2" />
          <LoginForm next={next} />
        </div>
      </section>
    </div>
  );
}
