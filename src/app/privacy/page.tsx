export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-6 py-12">
      <h1 className="text-4xl font-black text-navy">Privacy Policy</h1>
      <div className="mt-6 space-y-5 leading-7 text-slate-700">
        <p>StudyLea stores account details, consent timestamps, lesson activity, quiz answers, scores, and lesson progress needed to operate the service.</p>
        <p>Passwords are stored only in hashed form. Teacher and student account data should be limited to the information required for the selected role.</p>
        <p>Voluntary contributions may be handled by a third-party contribution provider. Their data practices apply when you leave StudyLea to use that provider.</p>
        <p>You may request account deletion or ask questions about your data through the administrator contact configured for the deployed service.</p>
      </div>
    </main>
  );
}
