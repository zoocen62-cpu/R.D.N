import { serviceArea } from "@/lib/service";

export function ServiceOverview() {
  return (
    <section className="w-full max-w-2xl rounded-3xl border border-slate-700 bg-slate-900 p-8 sm:p-14">
      <p className="font-semibold text-emerald-300">Rookie Driver Navigation</p>
      <h1 className="mt-3 text-5xl font-bold tracking-tight sm:text-7xl">R.D.N</h1>
      <p className="mt-6 text-xl leading-relaxed text-slate-200">
        초보운전자를 위한 내비게이션
      </p>
      <dl className="mt-10 grid gap-5 border-t border-slate-700 pt-6 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-slate-300">서비스 대상 지역</dt>
          <dd className="mt-1 font-semibold">{serviceArea.label}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-300">개발 상태</dt>
          <dd className="mt-1 font-semibold">기본 화면 구현</dd>
        </div>
      </dl>
    </section>
  );
}
