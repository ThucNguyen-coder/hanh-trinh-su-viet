import { Button } from '@/components/ui/button';
import { ChapterList } from '@/components/site/chapter-list';
import { TrialButton } from '@/components/site/trial-button';
import { Tide } from '@/components/site/tide';

export default function HomePage() {
  return (
    <main>
      <section className="relative overflow-hidden bg-river text-white">
        <div className="relative z-10 mx-auto grid max-w-6xl gap-5 px-4 pt-14 pb-60">
          <h1 className="max-w-3xl text-4xl font-extrabold md:text-6xl">
            Nếu đứng ở đó, bạn sẽ quyết định thế nào?
          </h1>
          <p className="max-w-xl text-lg">
            Sử Việt Hành đưa bạn vào một tình huống lịch sử dựng bằng 3D và để bạn tự chọn. Chọn
            đúng, câu chuyện đi tiếp. Chọn sai, bạn xem hệ quả, đọc điều đã thật sự xảy ra kèm nguồn
            tư liệu, rồi thử lại.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="primary">
              <a href="#chuong">Chọn chương để chơi</a>
            </Button>
            <TrialButton />
          </div>
        </div>
        <Tide className="absolute inset-x-0 bottom-0 h-56 w-full" />
      </section>
      <section id="chuong" className="mx-auto grid max-w-6xl gap-6 px-4 py-12">
        <h2 className="text-3xl font-bold">Các chương</h2>
        <ChapterList />
      </section>
    </main>
  );
}
