import Link from "next/link"
import { ArrowRightIcon, FileSearchIcon, LockKeyholeIcon, ScanTextIcon } from "lucide-react"
import { Logo } from "@/components/logo"
import { APP_FULL_NAME, APP_NAME } from "@/lib/brand"

const FEATURES = [
  {
    icon: FileSearchIcon,
    title: "Answers with the page they came from",
    body: "Ask in English, Hindi or Hinglish. Every fact carries a citation seal; one click opens the order or circular at the exact page, with the passage marked.",
  },
  {
    icon: ScanTextIcon,
    title: "Reads scanned gazettes too",
    body: "Scanned PDFs are read with OCR at ingestion, so old notifications and signed orders are searchable alongside digital files.",
  },
  {
    icon: LockKeyholeIcon,
    title: "Kept on our own server",
    body: "Documents, search and the language model all run on Delhi Police infrastructure. No external AI service sees a question or a page.",
  },
]

export default function Landing() {
  return (
    <div className="min-h-svh bg-background">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-5 sm:px-10">
        <Logo size={42} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-serif text-[22px] leading-tight font-semibold tracking-[0.02em]">{APP_NAME}</span>
          <span className="truncate text-[11px] leading-tight text-muted-foreground">{APP_FULL_NAME}</span>
        </span>
        <Link
          href="/login"
          className="inline-flex h-10 items-center rounded-xl border bg-card px-4 text-sm font-medium shadow-[0_1px_2px_rgba(13,23,51,0.04)] transition-colors hover:border-primary/40"
        >
          Sign in
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-6 sm:px-10">
        <section className="grid items-center gap-12 py-14 lg:grid-cols-[1.15fr_1fr] lg:py-20">
          <div>
            <div className="text-xs font-semibold tracking-[0.12em] text-gold-ink uppercase">Delhi Police · Knowledge desk</div>
            <h1 className="mt-4 font-serif text-[44px] leading-[1.05] font-medium tracking-[-0.02em] text-balance sm:text-[60px]">
              Ask the circulars.
              <br />
              <span className="text-primary">Get the page.</span>
            </h1>
            <p className="mt-5 max-w-[560px] text-[17px] leading-relaxed text-ink-2">
              {APP_NAME} answers questions from official orders, circulars and gazette notifications, and shows you the
              exact line it relied on, so you can check before you act.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/app"
                className="inline-flex h-12 items-center gap-2 rounded-[14px] bg-primary px-6 font-medium text-primary-foreground shadow-[0_8px_22px_rgba(28,58,148,0.25)] transition-colors hover:bg-primary/92"
              >
                Open {APP_NAME}
                <ArrowRightIcon className="size-4" />
              </Link>
              <span className="text-sm text-muted-foreground">For authorised personnel. Accounts are issued by an administrator.</span>
            </div>
          </div>

          <MockAnswer />
        </section>

        <section className="grid gap-5 border-t py-14 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex flex-col gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
                <Icon className="size-5" />
              </span>
              <h2 className="font-serif text-[21px] leading-snug font-semibold">{title}</h2>
              <p className="text-[15px] leading-relaxed text-ink-2">{body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-6 text-xs text-muted-foreground sm:px-10">
          <span>© Delhi Police</span>
          <span>Unauthorised access is prohibited.</span>
        </div>
      </footer>
    </div>
  )
}

/** An illustration of an answer with a citation (not real content), so visitors see what they get. */
function MockAnswer() {
  return (
    <div aria-hidden className="relative">
      <div className="absolute -inset-4 -z-10 rounded-[32px] bg-[radial-gradient(ellipse_at_top_right,var(--gold-soft),transparent_65%)]" />
      <div className="rounded-[22px] border bg-card p-5 shadow-[0_18px_50px_rgba(13,23,51,0.10)]">
        <div className="ml-auto w-fit max-w-[85%] rounded-[16px] rounded-br-md bg-navy-ink px-4 py-2.5 text-sm text-white">
          What is the procedure for registering a Zero FIR?
        </div>
        <div className="mt-4 flex flex-col gap-2.5 text-[15px] leading-relaxed">
          <p>
            Any police station must register the FIR regardless of jurisdiction, mark it as a{" "}
            <span className="bg-highlight/70 px-0.5">Zero FIR</span>, and transfer it to the competent police station
            <Seal n={1} />
          </p>
          <div className="rounded-xl border border-paper-line bg-paper px-3.5 py-3 text-[13px] text-ink-2">
            <div className="mb-1 text-[11px] font-semibold tracking-[0.08em] text-gold-ink uppercase">
              Evidence · from the cited page
            </div>
            The exact line from the source document appears here, so you can check the answer before acting on it.
          </div>
        </div>
      </div>
    </div>
  )
}

function Seal({ n }: { n: number }) {
  return (
    <span className="ml-1 inline-flex size-5 -translate-y-0.5 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-navy-ink">
      {n}
    </span>
  )
}
