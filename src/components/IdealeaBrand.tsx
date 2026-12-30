
import Image from "next/image";

type IdealeaBrandProps = {
  large?: boolean;
};

export default function IdealeaBrand({ large = false }: IdealeaBrandProps) {
  if (large) {
    return (
      <span className="flex items-center justify-center gap-4">
        <Image
          src="/logo.png"
          alt="StudyLea"
          width={68}
          height={68}
          priority
          className="h-[60px] w-[60px] shrink-0 rounded-2xl object-contain sm:h-[68px] sm:w-[68px]"
        />
        <span className="whitespace-nowrap text-[40px] font-extrabold tracking-tight sm:text-[48px]">
          <span className="text-slate-900 dark:text-white">Study</span>
          <span className="text-teal-600 dark:text-teal-300">Lea</span>
        </span>
      </span>
    );
  }

  return (
    <span className="flex min-w-0 items-center gap-[8px] sm:gap-[12px]">
      <Image
        src="/logo.png"
        alt="StudyLea"
        width={48}
        height={48}
        className="h-[36px] w-[36px] shrink-0 rounded-xl object-contain sm:h-[48px] sm:w-[48px]"
      />
      <span className="truncate whitespace-nowrap text-[17px] font-extrabold tracking-tight sm:text-[21px]">
        <span className="text-slate-900 dark:text-white">Study</span>
        <span className="text-teal-600 dark:text-teal-300">Lea</span>
      </span>
    </span>
  );
}
