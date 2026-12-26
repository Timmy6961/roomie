import { Check, Receipt, Repeat, Scale } from "lucide-react";
import { RoostLogo } from "@/components/roost-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CreateHouseholdForm } from "@/components/landing/create-household-form";
import { JoinCodeBar } from "@/components/landing/join-code-bar";
import { RecentHouseholdsList } from "@/components/landing/recent-list";

export default function LandingPage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="mx-auto w-full max-w-5xl px-4 sm:px-6 h-16 flex items-center justify-between">
        <RoostLogo />
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 sm:px-6 flex-1 pt-4 pb-16 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-8 lg:gap-12 items-start">
          {/* Left column: clear pitch + trust points */}
          <div className="space-y-6 lg:pt-4">
            <div className="space-y-4">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.06] text-foreground">
                Stop arguing about money and chores.
              </h1>
              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-lg">
                One shared link for roommates, couples, and small families. Log an expense in under
                10 seconds, see who owes whom, and keep chores rotating — no accounts, no app
                installs.
              </p>
            </div>

            <ul className="space-y-2.5 text-sm text-foreground/90">
              {[
                "Works from a single unguessable link — just drop it in your group chat",
                "Simplified debts: minimum transfers needed to square everyone up",
                "Recurring bills & auto-rotating weekly chores built right in",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-positive-soft text-positive">
                    <Check className="size-3.5 stroke-[2.5]" />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <RecentHouseholdsList />
          </div>

          {/* Right column: zero-friction start form */}
          <div className="space-y-3">
            <CreateHouseholdForm />
            <JoinCodeBar />
          </div>
        </div>

        {/* Crisp 3-column summary */}
        <section className="mt-14 sm:mt-20 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="surface p-5 space-y-2">
            <div className="inline-flex size-9 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <Receipt className="size-4" />
            </div>
            <h3 className="font-semibold">10-second expense entry</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Type the amount, tap who paid, done. Equal split by default, custom amounts or a quick
              receipt photo when you need it.
            </p>
          </div>

          <div className="surface p-5 space-y-2">
            <div className="inline-flex size-9 items-center justify-center rounded-xl bg-positive-soft text-positive">
              <Scale className="size-4" />
            </div>
            <h3 className="font-semibold">Instant settle-up math</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Always know the exact minimum payments to zero out the whole house. Mark settled in
              one tap.
            </p>
          </div>

          <div className="surface p-5 space-y-2">
            <div className="inline-flex size-9 items-center justify-center rounded-xl bg-warning-soft text-warning">
              <Repeat className="size-4" />
            </div>
            <h3 className="font-semibold">Chores that rotate themselves</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Check off “Take out bins” and Roomie automatically schedules next week’s turn for the
              next housemate in line.
            </p>
          </div>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t">
        <span>Roomie — built for peaceful shared homes.</span>
        <span>No sign-up required · Link is the key</span>
      </footer>
    </div>
  );
}
