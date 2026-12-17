
import Image from "next/image";

type IdealeaBrandProps = {
  large?: boolean;
};

export default function IdealeaBrand({ large = false }: IdealeaBrandProps) {
  if (large) {
    return (
      <Image
        src="/logo-brand.png"
        alt="studylea"
        width={1020}
        height={290}
        priority
        className="w-[320px] h-auto max-w-full object-contain"
      />
    );
  }

  return (
    <span className="flex items-center gap-3">
      <Image
        src="/logo.png"
        alt="studylea"
        width={56}
        height={56}
        className="h-14 w-14 shrink-0 rounded-xl object-contain"
      />
      <span className="font-extrabold tracking-tight text-base sm:text-xl">
        <span className="text-slate-900 dark:text-white">study</span>
        <span className="text-teal-600 dark:text-teal-300">lea</span>
      </span>
    </span>
  );
}
