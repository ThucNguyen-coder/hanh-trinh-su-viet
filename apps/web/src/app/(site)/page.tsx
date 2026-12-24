import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ChapterList } from '@/components/site/chapter-list';
import { TrialButton } from '@/components/site/trial-button';

export default function HomePage() {
  return (
    <main>
      {/* Both pictures come from the game itself: its last battle and its Ngô Quyền. */}
      <section className="relative isolate overflow-hidden bg-ink text-white">
        <Image
          src="/assets/tranh/tran-chay.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-20 object-cover object-[50%_60%]"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-ink/95 via-ink/70 to-ink/10" />
        <div className="mx-auto grid max-w-6xl px-4 md:min-h-[38rem] md:grid-cols-[1.15fr_1fr]">
          <div className="grid content-center gap-6 py-14">
            <h1 className="text-4xl font-extrabold md:text-6xl">
              Nếu đứng ở đó, bạn sẽ quyết định thế nào?
            </h1>
            <p className="max-w-xl text-lg">
              Sử Việt Hành đưa bạn vào một tình huống lịch sử dựng bằng 3D. Một rừng cọc dưới đáy
              sông, một đoàn chiến thuyền đang tới, và bạn đứng cạnh Ngô Quyền để chọn. Chọn đúng,
              câu chuyện đi tiếp. Chọn sai, bạn xem hệ quả, đọc điều đã thật sự xảy ra kèm nguồn sử,
              rồi thử lại.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="primary">
                <a href="#chuong">Chọn chương để chơi</a>
              </Button>
              <TrialButton />
            </div>
          </div>
          <Image
            src="/assets/chan-dung/ngo-quyen.webp"
            alt="Ngô Quyền trong game, mặc giáp vảy đồng, đội mũ trụ ngù đỏ"
            width={720}
            height={900}
            priority
            className="hidden max-h-[38rem] w-auto self-end justify-self-center drop-shadow-2xl md:block"
          />
        </div>
      </section>
      <section id="chuong" className="mx-auto grid max-w-6xl gap-6 px-4 py-12">
        <h2 className="text-3xl font-bold">Các chương</h2>
        <ChapterList />
      </section>
    </main>
  );
}
