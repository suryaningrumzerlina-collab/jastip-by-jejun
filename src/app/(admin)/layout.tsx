import { AdminNav } from '@/components/layout/AdminNav'
import { SWRProvider } from '@/components/providers/SWRProvider'
import { ActiveBatchProvider } from '@/components/providers/ActiveBatchProvider'

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <SWRProvider>
      <ActiveBatchProvider>
        <div className="relative min-h-dvh overflow-x-clip">
          {/* Atmospheric Blobs (-z-10) */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -top-20 -left-20 w-72 h-72 rounded-full bg-[#FF6B6B] opacity-10 blur-[90px] -z-10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-1/3 -right-24 w-72 h-72 rounded-full bg-[#4ECDC4] opacity-10 blur-[90px] -z-10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -bottom-24 left-1/4 w-72 h-72 rounded-full bg-[#FFE66D] opacity-15 blur-[90px] -z-10"
          />

          <AdminNav />

          <main className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-32 lg:pb-10 print:p-0 print:max-w-none">
            {children}
          </main>
        </div>
      </ActiveBatchProvider>
    </SWRProvider>
  )
}