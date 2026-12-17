/**
 * Change history:
 * - 2026-12-12: New public Support page describing optional donations to Idealea via Ko-fi.
 *   Uses the shared KOFI_URL and SUPPORT_SUMMARY from lib/support.ts.
 * - 2026-12-12: Page text replaced with the approved wording (voluntary contributions, use of funds, Ko-fi, not a charity, contact).
 * - 2026-12-12: Added SHOW_KOFI_BUTTON flag (off) so the Support on Ko-fi button is hidden until the real URL is set.
 * - 2026-12-12: Legal and financial wording revised: copyright-safe framing of sources, "free in the current version",
 *   refund stance, and payment-data/privacy notice with links to the Privacy Policy and Terms.
 * - 2026-12-12: Intro now states that lessons are AI-generated and may be inaccurate, matching the LessonReader disclaimer.
 * - 2026-12-12: Reworded the contribution invitation to "consider making a voluntary contribution", noting none is expected.
 * - 2026-12-12: Replaced the text Ko-fi button with Ko-fi's "Buy Me a Coffee" image button, still gated by SHOW_KOFI_BUTTON.
 */
import Link from "next/link";
import IdealeaBrand from "@/components/IdealeaBrand";
import { KOFI_URL, SHOW_KOFI_BUTTON } from "@/lib/support";

// studylea branding: study in teal-400 (light), lea in teal-700 (dark)
const Brand = () => (
  <div className="text-2xl font-bold dark:text-teal-300">
    <span className="text-teal-400 dark:text-teal-200">study</span>
    <span className="text-teal-700 dark:text-teal-600">lea</span>
  </div>
);

export const metadata = { title: "Support studylea | studylea" };

/**
 * Renders the public Support page: who builds Idealea, that donations are optional and
 * do not unlock features, and a link to the Ko-fi page that opens in a new tab.
 */
export default function SupportPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-slate-800 dark:text-slate-200">
        <div className="text-2xl font-bold dark:text-teal-300">
          <Link href="/" className="flex items-center gap-3" aria-label="Idealea home">
            <IdealeaBrand />
          </Link>
        </div>
      <h1 className="mt-8 text-3xl font-extrabold text-slate-900 dark:text-white">Support studylea</h1>
      <p className="mt-4 leading-7">
        studylea is a free personal learning project, independently developed and maintained by one developer. It creates
        AI-generated short lessons, key takeaways and quizzes, inspired by ideas from books, articles and other sources, for
        personal learning. Sources are credited where available, and contributions do not fund the sale or licensing of any
        source material. The content may be incomplete or inaccurate, so please check it against the original work(s).
      </p>
      <p className="mt-4 leading-7">
                If you find studylea useful, consider making a voluntary contribution to support its continued operation and development.
        Contributions are never expected.
      </p>

      <div className="mt-8 space-y-6 leading-7">
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Voluntary Contributions</h2>
          <p>
            studylea is free to use. All features and content available in the current version can be accessed without making
            any payment. This may change in future, and any change will be clearly communicated in the app.
          </p>
          <p className="mt-2">
            Contributions are entirely optional and do not provide additional features, privileges, priority access or any
            other special benefits.
          </p>
          <p className="mt-2">
            They are simply a way to show appreciation and support the project. They are not payments for goods, services,
            subscriptions or any particular outcome.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">How Contributions Are Used</h2>
          <p>
                      Contributions may help offset the costs of operating and maintaining studylea, including website hosting,
            infrastructure and AI-related services used to prepare and illustrate learning content.
          </p>
          <p className="mt-2">They may also help support the ongoing development and improvement of the project.</p>
          <p className="mt-2">
            Contributions are not allocated to any guaranteed purpose, and there is no obligation to continue developing or
            maintaining the project for any particular period.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Making a Contribution</h2>
          <p>
            Voluntary contributions are facilitated through Ko-fi, an independent third-party platform. Payments are processed
            through the payment methods made available by Ko-fi, such as PayPal or Stripe.
          </p>
          <p className="mt-2">
            Ko-fi and the relevant payment providers operate under their own terms, conditions and fee arrangements. Applicable
            platform or payment processing fees may apply.
          </p>
          <p className="mt-2">
            Contributions are generally non-refundable. If you were charged in error or charged more than once, contact the
            developer using the details below and each request will be considered individually. Ko-fi&apos;s and the payment
            provider&apos;s refund policies also apply.
          </p>
          <p className="mt-2">
                      studylea is not a registered charity or an approved Institution of a Public Character (IPC) in Singapore.
            Contributions are not charitable donations and do not qualify for tax deductions in Singapore.
          </p>
          {SHOW_KOFI_BUTTON && (
            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block">
              <img height={36} style={{ border: 0, height: 36 }} src="https://storage.ko-fi.com/cdn/kofi6.png?v=6" alt="Buy Me a Coffee at ko-fi.com" />
            </a>
          )}
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Contact</h2>
          <p>
            If you have any questions about studylea, voluntary contributions or the project in general, you can contact the
            developer at:
          </p>
          <p className="mt-2">
            <strong>Email:</strong>{" "}
            <a href="mailto:idealea.support@gmail.com" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">
              idealea.support@gmail.com
            </a>
          </p>
          <p className="mt-2">
            For payment-related enquiries, please include relevant transaction details where appropriate. Payment processing and
            refunds may be subject to Ko-fi&apos;s and the relevant payment provider&apos;s policies.
          </p>
          <p className="mt-2">
            studylea does not receive or store your card, bank or PayPal details. Payments are handled by Ko-fi and the payment
            provider, and their privacy policies apply to donor information they collect. Idealea&apos;s handling of account
            data is described in the <Link href="/privacy" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">Privacy Policy</Link>,
            and the <Link href="/terms" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">Terms of Use</Link> apply to use of the app.
          </p>
        </section>

        <p className="border-t border-slate-200 pt-6 dark:border-white/10">
          Thank you for taking the time to explore studylea. Whether you choose to contribute or simply continue using the app,
          your interest and support are appreciated.
        </p>
      </div>
    </main>
  );
}
