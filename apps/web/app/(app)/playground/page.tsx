import { AppContent, AppHeader } from "@/app/(app)/_components/app-header"
import { requirePageSession } from "@/infra/auth/session"
import { StatCard, StatCardGrid } from "@workspace/ui/components/stat-card"
import {
  ActivityIcon,
  CreditCardIcon,
  DollarSignIcon,
  UsersIcon,
} from "lucide-react"
import {
  Ticker,
  TickerIcon,
  TickerPrice,
  TickerPriceChange,
  TickerSymbol,
} from "@workspace/ui/components/ticker"
import { Pattern } from "@workspace/ui/components/examples/c-filters-1"
import { Pattern as Stepper } from "@workspace/ui/components/examples/c-stepper-20"
import { Pattern as Timeline } from "@workspace/ui/components/examples/c-timeline-4"
import { Pattern as FileType } from "@workspace/ui/components/examples/c-file-type-1"
import { FileUpload } from "@workspace/ui/components/file-upload"
import { Pattern as Kanban } from "@workspace/ui/components/examples/c-kanban-5"
import { Pattern as DateSelector } from "@workspace/ui/components/examples/c-date-selector-1"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { VideoPlayer } from "@workspace/ui/components/video-player"

import Image from "next/image"

export default async function PlaygroundPage() {
  await requirePageSession("/playground")

  const ticker = "GOOG"

  return (
    <>
      <AppHeader title="Playground" />
      <AppContent>
        <div className="flex flex-col gap-8">
          <StatCardGrid>
            <StatCard
              title="Total Revenue"
              value="$45,231.89"
              icon={<DollarSignIcon />}
              trend={{
                value: "+20.1%",
                direction: "up",
                label: "Compared to last month",
              }}
            />
            <StatCard
              title="Active Users"
              value="2,350"
              icon={<UsersIcon />}
              trend={{
                value: "+18.4%",
                direction: "up",
                label: "Across all workspaces",
              }}
            />
            <StatCard
              title="Subscriptions"
              value="573"
              icon={<CreditCardIcon />}
              trend={{
                value: "-2.3%",
                direction: "down",
                label: "30-day churn adjustment",
              }}
            />
            <StatCard
              title="Uptime"
              value="99.98%"
              icon={<ActivityIcon />}
              trend={{
                value: "0.0%",
                direction: "neutral",
                label: "Last 30 days",
              }}
            />
          </StatCardGrid>
          <Pattern />
          <FileType />
          <DateSelector />
          <Stepper />
          <Timeline />
          <FileUpload
            defaultItems={[
              {
                id: "default-1",
                src: "https://picsum.photos/1000/800?grayscale&random=4",
                alt: "Product view 1",
              },
              {
                id: "default-2",
                src: "https://picsum.photos/1000/800?grayscale&random=5",
                alt: "Product view 2",
              },
              {
                id: "default-3",
                src: "https://picsum.photos/1000/800?grayscale&random=6",
                alt: "Product view 3",
              },
              {
                id: "default-4",
                src: "https://picsum.photos/1000/800?grayscale&random=7",
                alt: "Product view 4",
              },
            ]}
          />
          <Kanban />
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Video Player</CardTitle>
              <CardDescription>
                Responsive Video.js 10 player with keyboard shortcuts, playback
                speed, PiP, and fullscreen controls.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <VideoPlayer
                src="https://stream.mux.com/BV3YZtogl89mg9VcNBhhnHm02Y34zI1nlMuMQfAbl3dM.m3u8"
                defaultPlaybackRates={[0.5, 1, 1.25, 1.5, 2]}
              />
            </CardContent>
          </Card>
          <p>
            In other autonomous vehicle news, Alphabet-owned{" "}
            <Ticker className="rounded-full bg-muted p-1 pr-2 text-xs">
              <TickerIcon asChild>
                <Image
                  alt={ticker}
                  height={20}
                  src={
                    process.env.NEXT_PUBLIC_LOGO_DEV_TOKEN
                      ? `https://img.logo.dev/ticker/${ticker}?token=${process.env.NEXT_PUBLIC_LOGO_DEV_TOKEN}&size=20&retina=true`
                      : `https://img.logo.dev/ticker/${ticker}?size=20&retina=true`
                  }
                  width={20}
                />
              </TickerIcon>
              <TickerSymbol symbol={ticker} />
              <TickerPrice price={175.41} />
              <TickerPriceChange change={2.13} />
            </Ticker>{" "}
            Waymo is looking to bring its robotaxi service to New York.
          </p>
        </div>
      </AppContent>
    </>
  )
}
