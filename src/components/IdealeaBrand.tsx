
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
    <span className="flex min-w-0 items-center gap-[8px] sm:gap-[12px]">
      <Image
        src="/logo.png"
        alt="studylea"
        width={48}
        height={48}
        className="h-[36px] w-[36px] shrink-0 rounded-xl object-contain sm:h-[48px] sm:w-[48px]"
      />
      <span className="truncate whitespace-nowrap text-[17px] font-extrabold tracking-tight sm:text-[21px]">
        <span className="text-slate-900 dark:text-white">study</span>
        <span className="text-teal-600 dark:text-teal-300">lea</span>
      </span>
    </span>
  );
}
