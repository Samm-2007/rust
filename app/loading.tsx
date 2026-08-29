import Image from "next/image";

export default function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#030b4f]">
      <Image
        src="/site-icon.png"
        alt="Loading"
        width={340}
        height={340}
        className="animate-pulse"
        priority
      />
    </div>
  );
}
